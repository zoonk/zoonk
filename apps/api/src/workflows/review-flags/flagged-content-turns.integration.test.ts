import { waitForSleep } from "@workflow/vitest";
import { generateStatuteDrills } from "@zoonk/ai/tasks/items/statute-drills";
import { recordSourceChangeNotice } from "@zoonk/core/library/sources/source-change-notices";
import { db, foundRow } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { taskResult } from "../_test-utils/recorded-outputs";
import { flaggedContentWorkflow } from "./flagged-content-workflow";

vi.mock("@zoonk/ai/tasks/items/statute-drills", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateStatuteDrills: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/items/solve-items", async (importOriginal) => {
  const { solveLikeTheKeys } = await import("../_test-utils/solved-items");
  return { ...(await importOriginal<object>()), solveItems: vi.fn(solveLikeTheKeys) };
});

const DRILLS = {
  drills: [
    {
      context: null,
      difficulty: "medium" as const,
      format: "trueFalse" as const,
      image: null,
      isTrue: true,
      misconception: null,
      reason: "O art. 13 agora fixa quinze dias.",
      reference: "Art. 13",
      statement: "A posse ocorrerá no prazo de quinze dias contados da publicação do ato.",
      visual: null,
    },
  ],
  dropped: [],
};

function drillsResult() {
  return taskResult(DRILLS) as Awaited<ReturnType<typeof generateStatuteDrills>>;
}

async function flaggedDrill() {
  const [law, skill, blueprint] = await Promise.all([
    sourceFixture({
      extractedText:
        "Art. 13. A posse ocorrerá no prazo de quinze dias contados da publicação do ato de provimento.",
      language: "pt",
      title: "Lei nº 8.112, de 11 de dezembro de 1990",
    }),
    skillFixture(),
    examBlueprintFixture({ country: "PT", language: "pt" }),
  ]);

  const item = await itemFixture({
    examBlueprintId: blueprint.id,
    format: "trueFalse",
    generatedAt: new Date(Date.now() - MS_PER_DAY),
    language: "pt",
    skillId: skill.id,
    sourceCitation: "Lei nº 8.112, Art. 13",
    sourceId: law.id,
  });

  const owed = await unnoticedSourceChangeFixture({ previousHash: "old", sourceId: law.id });

  const notice = await recordSourceChangeNotice({
    ...owed,
    contentHash: "new",
    fields: ["text"],
    language: "pt",
    message: "A lei mudou: a posse agora ocorre em quinze dias.",
    provenance: { generatedAt: new Date(), model: "test", promptVersion: "v1", runId: "r1" },
    sourceId: law.id,
  });

  assert(notice, "The owed change should get its notice.");
  const flags = await db.query.contentReviewFlags.findMany({ where: { noticeId: notice.id } });
  return { flagIds: flags.map((flag) => flag.id), item, law };
}

describe("flagged content turns", () => {
  it("makes Rewrite now wait while an earlier run rewrites the same drills, so they're written once", async () => {
    const { flagIds, item, law } = await flaggedDrill();
    const writing = Promise.withResolvers<null>();
    const written = Promise.withResolvers<null>();
    const rewroteToo = Promise.withResolvers<null>();

    vi.mocked(generateStatuteDrills)
      .mockImplementationOnce(async () => {
        writing.resolve(null);
        await written.promise;
        return drillsResult();
      })
      .mockImplementation(async () => {
        rewroteToo.resolve(null);
        return drillsResult();
      });

    const earlier = await start(flaggedContentWorkflow, [{ flagIds }]);
    await writing.promise;

    const rewrite = await start(flaggedContentWorkflow, [{ flagIds }]);
    const turn = await Promise.race([waitForSleep(rewrite), rewroteToo.promise]);

    expect(generateStatuteDrills).toHaveBeenCalledOnce();

    assert(turn);
    written.resolve(null);

    await expect(earlier.returnValue).resolves.toStrictEqual({
      drillsRewritten: 1,
      itemsRewritten: 0,
      lessonsPulled: [],
    });

    await rewrite.wakeUp({ correlationIds: [turn] });

    await expect(rewrite.returnValue).resolves.toStrictEqual({
      drillsRewritten: 0,
      itemsRewritten: 0,
      lessonsPulled: [],
    });

    expect(vi.mocked(generateStatuteDrills).mock.calls[0]?.[0]).toMatchObject({
      articles: [{ reference: "Art. 13", text: expect.stringContaining("quinze dias") }],
      count: 1,
      country: "PT",
      language: "pt",
      style: "cebraspe",
    });

    const updated = foundRow(await db.query.items.findFirst({ where: { id: item.id } }));

    expect(updated).toMatchObject({
      content: expect.objectContaining({ statement: DRILLS.drills[0]?.statement }),
      examBlueprintId: item.examBlueprintId,
      sourceCitation: item.sourceCitation,
      sourceHash: law.contentHash,
      sourceId: law.id,
    });

    expect(generateStatuteDrills).toHaveBeenCalledOnce();
  });
});
