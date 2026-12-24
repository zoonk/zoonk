import { GatewayInvalidRequestError } from "@ai-sdk/gateway";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkLocalBudget } from "./local-budget";
import { isLocalRun, withLocalGateway } from "./local-gateway";
import { localTierMiddleware, runAtProductionTier } from "./local-tier";

describe("local AI spend", () => {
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

  it("stops a run that doesn't fit what every machine has left this month, and only warns past a day's amount", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "dev-key");
    const today = new Date().toISOString().slice(0, 10);
    const requests: string[] = [];
    let body: unknown = { results: [{ day: today, market_cost: 9.5, request_count: 2 }] };

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      requests.push(`${String(input)} ${new Headers(init?.headers).get("authorization")}`);
      return Response.json(body);
    });

    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    // A small run just runs, without a report.
    await expect(checkLocalBudget({ needUsd: 1 })).resolves.toBeNull();
    expect(write).not.toHaveBeenCalled();

    await expect(checkLocalBudget({ needUsd: 1.01 })).resolves.toBeNull();

    expect(write).toHaveBeenLastCalledWith(
      expect.stringMatching(/Warning: past \$10\.00 in a day/u),
    );

    await expect(checkLocalBudget({ needUsd: 90.51 })).resolves.toMatch(
      /Stopped before spending.*pnpm ai:spend/u,
    );

    body = {
      results: [
        { day: "2000-01-01", market_cost: 100, request_count: 3 },
        { day: today, market_cost: 0, request_count: 0 },
      ],
    };

    await expect(checkLocalBudget({ needUsd: 0, unknown: true })).resolves.toMatch(/Stopped/u);
    expect(requests[0]).toMatch(/api_key_id=self.*Bearer dev-key$/u);
  });

  it("never reads a report that changed shape as nothing spent", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "dev-key");
    vi.stubGlobal("fetch", async () => Response.json({}));

    await expect(checkLocalBudget({ needUsd: 2 })).rejects.toThrow(/changed shape/u);
  });

  it("work known to cost nothing doesn't pay for a report", async () => {
    const report = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", report);

    await expect(checkLocalBudget({ needUsd: 0 })).resolves.toBeNull();
    expect(report).not.toHaveBeenCalled();
  });
});
