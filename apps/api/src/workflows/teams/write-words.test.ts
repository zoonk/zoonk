import { randomUUID } from "node:crypto";
import { translateCompanyWords } from "@zoonk/ai/tasks/teams/translate-company-words";
import { db, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { describe, expect, it, vi } from "vitest";
import { listCharges } from "../../../../../packages/core/src/_test-utils/company-learner";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { spendOn } from "../../../../../packages/core/src/teams/_test-utils/spend-on";
import { readCompanyPart } from "../../../../../packages/core/src/teams/required/company-part";
import { keepText } from "../../../../../packages/core/src/teams/work/texts";
import { holdCourse } from "../../../../../packages/core/src/teams/writing/hold-writing";
import { teamsJobWorkflow } from "./teams-job-workflow";

vi.mock("@zoonk/ai/tasks/teams/translate-company-words", () => ({
  translateCompanyWords: vi.fn(),
}));

/** Longer than one call writes, with an empty line between its parts. */
const POLICY = ["Tell Leo.", "", ...Array.from({ length: 3 }, () => "word ".repeat(1200))].join(
  "\n",
);

async function pressWrite() {
  const { db: client, organizationId } = await payingTeam();

  const policyHash = await keepText(client, {
    kind: "policy",
    language: "en",
    title: "Respect",
    words: POLICY,
  });

  const { id: trainingId } = foundRow(
    await client
      .insert(tables.teamsTrainings)
      .values({
        companyFacts: { inOthers: { es: { askedAt: new Date().toISOString() } } },
        policyHash,
        state: "ready",
        title: "Harassment",
      })
      .returning(),
  );

  const requestId = randomUUID();

  const held = await db.transaction((tx) =>
    holdCourse(tx, {
      courseId: `words:${trainingId}:es`,
      now: new Date(),
      payer: { kind: "company", organizationId },
      requestId,
    }),
  );

  const holdId = held.status === "held" ? held.holdId : null;

  const { error } = await safeAsync(() =>
    teamsJobWorkflow({
      holdId,
      job: "writeWords",
      language: "es",
      organizationId,
      requestId,
      trainingId,
    }),
  );

  const training = foundRow(
    await client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
  );

  return { client, error, organizationId, policyHash, said: readCompanyPart(training).inOthers.es };
}

type Written = Awaited<ReturnType<typeof translateCompanyWords>>;

describe("what a company wrote, in another language", () => {
  it("is whole in it, line by line, on the company's bill", async () => {
    vi.mocked(translateCompanyWords).mockImplementation(async ({ analytics, lines }) => {
      await spendOn(analytics?.holdId ?? "", 500);
      return { data: { lines: lines.map((line) => `es ${line}`) } } as Written;
    });

    const { client, organizationId, policyHash, said } = await pressWrite();

    expect(said).toMatchObject({ askedAt: null, policy: { of: policyHash } });

    const text = foundRow(
      await client.query.teamsTexts.findFirst({ where: { hash: said?.policy?.hash ?? "" } }),
    );

    expect(text).toMatchObject({ language: "es", title: "es Respect" });

    expect(text.words.split("\n").map((line) => line.slice(0, 12))).toStrictEqual([
      "es Tell Leo.",
      "",
      ...Array.from({ length: 3 }, () => "es word word"),
    ]);

    await expect(listCharges(organizationId)).resolves.not.toHaveLength(0);
  });

  it("can be asked for again when it couldn't be written, and costs nothing", async () => {
    vi.mocked(translateCompanyWords).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 500);
      throw new Error("No words came back");
    });

    const { error, organizationId, said } = await pressWrite();

    expect(error?.message).toBe("No words came back");
    expect(said).toMatchObject({ askedAt: null, policy: null });
    await expect(listCharges(organizationId)).resolves.toHaveLength(0);
  });
});
