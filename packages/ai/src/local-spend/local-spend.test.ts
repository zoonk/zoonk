import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GatewayInvalidRequestError } from "@ai-sdk/gateway";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SPENT_ON } from "../provenance/ai-generation-event";
import { collectRunCalls } from "../provenance/billed-calls";
import { withSpendTag } from "../spend-tags";
import {
  allowBranchSpend,
  countSpendElsewhere,
  localBranch,
  readSpendCalls,
  readSpendReport,
  recordLocalCall,
  refuseLocalSpend,
} from "./local-budget";
import { isLocalRun, withLocalGateway } from "./local-gateway";
import { localTierMiddleware, runAtProductionTier } from "./local-tier";

const answerCosting = (usd: string) =>
  new Response(`{"text":"Hi","providerMetadata":{"gateway":{"cost":"0","marketCost":"${usd}"}}}`);

describe("local AI spend", () => {
  // The ledger lives in the home folder.
  beforeEach(() => {
    vi.stubEnv("HOME", mkdtempSync(join(tmpdir(), "ai-spend-")));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("a call from a contributor's machine goes out only with the local AI key, tagged with its branch", async () => {
    const sent: Headers[] = [];

    const send = withLocalGateway(async (_input, init) => {
      sent.push(new Headers(init?.headers));
      return new Response("{}");
    });

    await send("https://gateway", { headers: { authorization: "Bearer key" } });

    await expect(
      send("https://gateway", {
        headers: { "ai-gateway-auth-method": "oidc", authorization: "Bearer login" },
      }),
    ).rejects.toBeInstanceOf(GatewayInvalidRequestError);

    await expect(send("https://gateway")).rejects.toThrow(/AI_GATEWAY_API_KEY/u);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.get("ai-reporting-tags")).toMatch(/^.{1,64}$/u);
  });

  it("says what Zoonk paid for beside the branch, and nothing where that isn't known", async () => {
    const sent: (string | null)[] = [];

    const keep = async (_input: unknown, init?: RequestInit) => {
      sent.push(new Headers(init?.headers).get("ai-reporting-tags"));
      return new Response("{}");
    };

    const call = { headers: { authorization: "Bearer key" } };
    const local = withLocalGateway(keep);
    const deployed = withSpendTag(keep);
    const run = { spentOn: SPENT_ON[0], start: async () => {}, steps: [] };

    await collectRunCalls(run, async () => {
      await local("https://gateway", call);
      await deployed("https://gateway", call);
    });

    await deployed("https://gateway", call);

    expect(sent).toStrictEqual([`${localBranch()},teams-law-course`, "teams-law-course", null]);
  });

  it("a deployment is never a local run, but `vercel dev` on a machine is", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");

    expect(isLocalRun()).toBe(false);

    vi.stubEnv("VERCEL_ENV", "development");

    expect(isLocalRun()).toBe(true);
  });

  const transform = localTierMiddleware.transformParams;

  async function tierOf(serviceTier: string): Promise<unknown> {
    const params = await transform?.({
      model: {} as never,
      params: { prompt: [], providerOptions: { gateway: { models: [], serviceTier } } },
      type: "generate",
    });

    return params?.providerOptions?.gateway?.serviceTier;
  }

  it("a local call pays the standard tier instead of priority, and keeps flex", async () => {
    await expect(tierOf("priority")).resolves.toBeUndefined();
    await expect(tierOf("flex")).resolves.toBe("flex");
  });

  it("a latency sample keeps priority, so it measures the learner's wait", async () => {
    await expect(runAtProductionTier(() => tierOf("priority"))).resolves.toBe("priority");
  });

  it("counts what each answer cost and stops the branch at its amount, until the owner allows more", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answerCosting("2.9"))
      .mockResolvedValueOnce(
        new Response('data: {"type":"text-delta"}\n\ndata: {"marketCost":"0.2"}\n\n'),
      )
      .mockResolvedValueOnce(answerCosting("0.1"));

    const call = async () => {
      const answer = await withLocalGateway(send)("https://gateway", {
        headers: { "ai-language-model-id": "openai/gpt-6-luna", authorization: "Bearer key" },
      });

      await answer.text();
    };

    await call();
    await call();
    await vi.waitFor(() => expect(readSpendCalls()).toHaveLength(2));

    await expect(call()).rejects.toBeInstanceOf(GatewayInvalidRequestError);
    expect(send).toHaveBeenCalledTimes(2);

    allowBranchSpend({ branch: localBranch(), usd: 1, why: "Yes, one more run" });
    await call();
    await vi.waitFor(() => expect(readSpendCalls()).toHaveLength(3));

    expect(refuseLocalSpend({ branch: localBranch(), needUsd: 1.5 })).toMatch(
      /\$3\.20 of \$4\.10/u,
    );

    expect(refuseLocalSpend({ branch: "another", needUsd: 3 })).toBeNull();
  });

  it("counts every machine in the month, and only the owner's yes goes past it", async () => {
    const today = new Date().toISOString().slice(0, 10);

    vi.stubGlobal("fetch", async () =>
      Response.json({ results: [{ day: today, market_cost: 98, request_count: 3 }] }),
    );

    // The gateway's report can't hold a live call.
    const call = { branch: "a-call", job: "start", model: "openai/gpt-live-1.1", usd: 2 };
    recordLocalCall({ ...call, direct: true });
    await countSpendElsewhere({ key: "dev-key" });

    expect(refuseLocalSpend({ branch: "a-branch" })).toMatch(/\$100\.00 of \$100\.00 this month/u);

    allowBranchSpend({ branch: "a-branch", usd: 2, why: "Yes, for the exam's reading" });

    expect(refuseLocalSpend({ branch: "a-branch", needUsd: 2 })).toBeNull();
    expect(refuseLocalSpend({ branch: "another" })).toMatch(/Stopped/u);
  });

  it("never reads a report that changed shape as nothing spent", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));

    await expect(readSpendReport({ group: "day", key: "dev-key" })).rejects.toThrow(
      /changed shape/u,
    );
  });
});
