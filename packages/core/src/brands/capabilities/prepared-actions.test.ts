import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  brandMemberFixture,
  signBrandAction,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { companyWorld } from "../../_test-utils/company-world";
import { approveBrandAction, getBrandActionRequest } from "../approvals/brand-action-approval";
import { startPages } from "../pages/start-pages";
import { BRAND_CAPABILITIES } from "./registry";
import { runBrandCapability } from "./run-capability";

vi.mock("../pages/start-pages", () => ({ startPages: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/check-brand-address", () => ({
  checkBrandAddress: () => Promise.resolve({ data: { verdict: "fits" } }),
}));

type User = Parameters<typeof logInCommandLine>[0];

/** What a person's tool prepares, and the request its link opens. */
async function prepare({
  company,
  input = {},
  name,
  user,
}: {
  company: string;
  input?: object;
  name: string;
  user: User;
}) {
  const capability = BRAND_CAPABILITIES.find((candidate) => candidate.name === name);

  if (!capability) {
    throw new Error(`No capability ${name}`);
  }

  await logInCommandLine(user);
  const result = await runBrandCapability({ capability, company, input });
  sendNoToken();

  const { approveAt = "" } =
    result.status === "ok" ? (result.data as { approveAt: string }) : { approveAt: "" };

  return { requestId: approveAt.split("/").at(-1) ?? "", result };
}

function readSite(organizationId: string) {
  return db.query.brandSites
    .findFirst({
      columns: { languages: true, monthlyLimitMicros: true, paysJobPrep: true },
      where: { organizationId },
    })
    .then(foundRow);
}

describe("what a company's own AI prepares for its person to sign", () => {
  beforeEach(() => vi.mocked(startPages).mockResolvedValue());

  afterEach(() => vi.clearAllMocks());

  it("does exactly what was asked, only after its own person's passkey", async () => {
    const { organizationId, owner } = await companyWorld();
    const id = randomUUID();
    const address = `days-${id.slice(0, 13)}`;

    const { slug } = foundRow(
      await db
        .update(tables.organizations)
        .set({ domain: `co${id.replaceAll("-", "")}.com` })
        .where(eq(tables.organizations.id, organizationId))
        .returning(),
    );

    const readSlug = () =>
      db.query.organizations
        .findFirst({ columns: { slug: true }, where: { id: organizationId } })
        .then(foundRow);

    const before = await readSite(organizationId);

    const prepared = [
      await prepare({
        company: organizationId,
        input: { limitCents: 7500 },
        name: "prepare_monthly_limit",
        user: owner,
      }),
      await prepare({ company: organizationId, name: "prepare_pay_for_applicants", user: owner }),
      await prepare({
        company: organizationId,
        input: { language: "es" },
        name: "prepare_page_language",
        user: owner,
      }),
      await prepare({
        company: organizationId,
        input: { name: address },
        name: "prepare_page_address",
        user: owner,
      }),
    ];

    expect(prepared.map(({ result }) => result.status)).toStrictEqual(["ok", "ok", "ok", "ok"]);
    await expect(readSite(organizationId)).resolves.toStrictEqual(before);
    await expect(readSlug()).resolves.toStrictEqual({ slug });

    const [limit] = prepared;
    const requestId = limit?.requestId ?? "";

    // The link works for nobody else, not even another owner, nor for the tool itself.
    const { user: other } = await brandMemberFixture({ organizationId, role: "owner" });
    await signInAs(other);

    await expect(getBrandActionRequest(requestId)).resolves.toStrictEqual({ status: "notFound" });

    await logInCommandLine(owner);

    await expect(approveBrandAction({ requestId, reviewed: "" })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    sendNoToken();
    const key = await signInWithPasskey(owner);

    await expect(getBrandActionRequest(requestId)).resolves.toMatchObject({
      action: {
        details: { prices: { finishedLesson: 10, month: 4900, newLessonAi: 60 }, toCents: 7500 },
        kind: "setMonthlyLimit",
      },
      via: expect.any(String),
    });

    const answers = [];

    for (const { requestId: asked } of prepared) {
      // oxlint-disable-next-line no-await-in-loop -- One person signs one after another.
      answers.push(await approveBrandAction(await signBrandAction({ key, requestId: asked })));
    }

    expect(answers.map(({ status }) => status)).toStrictEqual(["done", "done", "done", "done"]);
    await expect(readSlug()).resolves.toStrictEqual({ slug: address });

    await expect(readSite(organizationId)).resolves.toStrictEqual({
      languages: [...before.languages, "es"],
      monthlyLimitMicros: 75_000_000n,
      paysJobPrep: true,
    });

    expect(startPages).toHaveBeenCalledExactlyOnceWith([{ language: "es", organizationId }]);
  });

  it("tells the AI why a limit under the page's own price can't work", async () => {
    const { organizationId, owner } = await companyWorld();

    const ask = async (limitCents: number) => {
      const { result } = await prepare({
        company: organizationId,
        input: { limitCents },
        name: "prepare_monthly_limit",
        user: owner,
      });

      return result;
    };

    await expect(ask(2000)).resolves.toMatchObject({
      message: expect.stringContaining("4900 is the lowest"),
      status: "invalid",
    });

    await expect(ask(4900)).resolves.toMatchObject({ status: "ok" });
  });

  it("keeps the bill to an owner's tool, and says when a language is already there", async () => {
    const { organizationId } = await companyWorld();
    const { user: admin } = await brandMemberFixture({ organizationId, role: "admin" });
    const asAdmin = { company: organizationId, user: admin };

    const answers = [
      await prepare({ ...asAdmin, input: { limitCents: 0 }, name: "prepare_monthly_limit" }),
      await prepare({ ...asAdmin, name: "prepare_pay_for_applicants" }),
      await prepare({ ...asAdmin, input: { language: "es" }, name: "prepare_page_language" }),
      await prepare({ ...asAdmin, input: { language: "en" }, name: "prepare_page_language" }),
    ];

    expect(answers.map(({ result }) => result)).toMatchObject([
      { status: "forbidden" },
      { status: "forbidden" },
      { status: "ok" },
      { message: "The page is already in this language.", status: "invalid" },
    ]);
  });
});
