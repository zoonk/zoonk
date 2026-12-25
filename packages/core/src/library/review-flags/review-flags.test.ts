import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, beforeEach, describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import { keyChecked } from "../items/_test-utils/generated-items";
import { saveLessonContent } from "../lessons/_utils/save-lesson-content";
import { createSourceChangeNotice } from "../sources/content-review-flags";
import { recordSourceChangeNotice } from "../sources/source-change-notices";
import { prepareFlaggedContent } from "./flagged-content";
import { approveReviewFlagRewrite, dismissReviewFlagForAdmin } from "./review-flags-admin";
import { replaceFlaggedDrills } from "./rewrite-flagged-drills";

const LAW_TEXT = [
  "Art. 13. A posse ocorrerá no prazo de trinta dias contados da publicação do ato de provimento.",
  "Art. 14. A posse em cargo público dependerá de prévia inspeção médica oficial.",
].join("\n");

const NEW_LAW_HASH = "law-after-the-change";

const PROVENANCE = generatedProvenance({
  generatedAt: new Date(),
  model: "test/model",
  promptVersion: "v1",
  runId: "r1",
});

function daysAgo(days: number) {
  return new Date(Date.now() - days * MS_PER_DAY);
}

async function noticeFor(sourceId: string) {
  const owed = await unnoticedSourceChangeFixture({ previousHash: "old", sourceId });

  const notice = await recordSourceChangeNotice({
    ...owed,
    contentHash: NEW_LAW_HASH,
    fields: ["text"],
    language: "pt",
    message: "A lei mudou: a posse agora ocorre em quinze dias.",
    provenance: PROVENANCE,
    sourceId,
  });

  assert(notice, "The owed change should get its notice.");
  return notice;
}

async function lawWithDependents() {
  const [law, skill] = await Promise.all([
    sourceFixture({
      extractedText: LAW_TEXT,
      language: "pt",
      title: "Lei nº 8.112, de 11 de dezembro de 1990",
    }),
    skillFixture(),
  ]);

  const [citing, other] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed" }),
    libraryLessonFixture({ contentStatus: "completed" }),
  ]);

  const [drill, later] = await Promise.all([
    itemFixture({
      format: "trueFalse",
      generatedAt: daysAgo(3),
      language: "pt",
      skillId: skill.id,
      sourceCitation: "Lei nº 8.112, Art. 13",
      sourceId: law.id,
    }),
    itemFixture({ skillId: skill.id, sourceHash: NEW_LAW_HASH, sourceId: law.id }),
    libraryStepFixture({ generatedAt: daysAgo(3), lessonId: citing.id, sourceId: law.id }),
    libraryStepFixture({ generatedAt: daysAgo(3), lessonId: other.id }),
  ]);

  return { citing, drill, later, law, other };
}

describe("flags on a changed source", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("flags the lessons citing the source and the questions written from it before the change", async () => {
    const { citing, drill, later, law, other } = await lawWithDependents();

    const notice = await noticeFor(law.id);

    const flags = await db.query.contentReviewFlags.findMany({ where: { noticeId: notice.id } });

    expect(flags.map((flag) => flag.lessonId ?? flag.itemId)).toStrictEqual(
      expect.arrayContaining([citing.id, drill.id]),
    );

    expect(flags).toHaveLength(2);

    expect(flags.every((flag) => flag.status === "open")).toBe(true);
    expect(flags.map((flag) => flag.lessonId)).not.toContain(other.id);
    expect(flags.map((flag) => flag.itemId)).not.toContain(later.id);
  });

  it("flags what cites the notice an exam's corrected notice replaces", async () => {
    const [original, erratum] = await Promise.all([
      sourceFixture({ language: "pt", title: "Edital TJ-CE 2026" }),
      sourceFixture({ language: "pt", title: "Retificação do edital TJ-CE 2026" }),
    ]);

    const [blueprint, lesson] = await Promise.all([
      examBlueprintFixture({ language: "pt", sourceId: original.id }),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    await libraryStepFixture({
      generatedAt: daysAgo(2),
      lessonId: lesson.id,
      sourceId: original.id,
    });

    await db.transaction((tx) =>
      createSourceChangeNotice({
        data: {
          contentHash: "new",
          examBlueprintId: blueprint.id,
          fields: ["edition.questionCount"],
          generatedAt: new Date(),
          language: "pt",
          message: "O edital mudou: agora são 60 questões.",
          model: "test/model",
          previousHash: "old",
          promptVersion: "v1",
          runId: "r1",
          sourceId: erratum.id,
        },
        replacedSourceId: blueprint.sourceId,
        tx,
      }),
    );

    await expect(
      db.$count(
        tables.contentReviewFlags,
        matching.contentReviewFlags({ lessonId: lesson.id, status: "open" }),
      ),
    ).resolves.toBe(1);
  });
});

describe("a rewritten lesson", () => {
  it("resolves its flags when the new version is saved", async () => {
    const { citing, law } = await lawWithDependents();
    const notice = await noticeFor(law.id);
    const workflowRunId = crypto.randomUUID();

    await db
      .update(tables.lessons)
      .set({ contentRunId: workflowRunId, contentStatus: "running" })
      .where(eq(tables.lessons.id, citing.id));

    const saved = await saveLessonContent({
      language: "pt",
      lessonId: citing.id,
      screens: [
        {
          content: { text: "A posse ocorre em quinze dias.", title: "A posse" },
          kind: "explanation",
          mathItem: null,
          provenance: { ...PROVENANCE, sources: [] },
          skillId: null,
        },
      ],
      summary: { ideas: [{ text: "A posse ocorre em quinze dias." }], shape: "hub" },
      workflowRunId,
    });

    expect(saved).toBe(2);

    await expect(
      db.query.contentReviewFlags
        .findFirst({ where: { lessonId: citing.id, noticeId: notice.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ resolvedAt: expect.any(Date), status: "rewritten" });
  });
});

describe("the flag sweep", () => {
  it("lists flagged lessons and groups a changed law's drills with the article's new text", async () => {
    const { citing, drill, law } = await lawWithDependents();
    const notice = await noticeFor(law.id);

    const flags = await db.query.contentReviewFlags.findMany({ where: { noticeId: notice.id } });
    const flagIds = flags.map((flag) => flag.id);

    const flagged = await prepareFlaggedContent({ flagIds });

    expect(flagged.lessonIds).toStrictEqual([citing.id]);

    expect(flagged.drillGroups).toStrictEqual([
      {
        article: { reference: "Art. 13", text: expect.stringContaining("trinta dias") },
        citation: "Lei nº 8.112, Art. 13",
        country: null,
        format: "trueFalse",
        itemIds: [drill.id],
        language: "pt",
        law: {
          shortName: "Lei nº 8.112",
          title: "Lei nº 8.112, de 11 de dezembro de 1990",
          url: law.url,
        },
        practitioner: false,
        preparedAt: expect.any(Date),
        sourceHash: law.contentHash,
        sourceId: law.id,
        style: "cebraspe",
      },
    ]);
  });

  it("keeps drills on the same article separate by language and exam country", async () => {
    const { drill, law } = await lawWithDependents();

    const [brazil, portugal] = await Promise.all([
      examBlueprintFixture({ country: "BR" }),
      examBlueprintFixture({ country: "PT" }),
    ]);

    const shared = {
      format: drill.format,
      generatedAt: drill.generatedAt,
      skillId: drill.skillId,
      sourceCitation: drill.sourceCitation,
      sourceId: law.id,
    };

    const [br, pt, en] = await Promise.all([
      itemFixture({ ...shared, examBlueprintId: brazil.id, language: "pt" }),
      itemFixture({ ...shared, examBlueprintId: portugal.id, language: "pt" }),
      itemFixture({ ...shared, examBlueprintId: portugal.id, language: "en" }),
    ]);

    const notice = await noticeFor(law.id);
    const flags = await db.query.contentReviewFlags.findMany({ where: { noticeId: notice.id } });
    const { drillGroups } = await prepareFlaggedContent({ flagIds: flags.map(({ id }) => id) });

    expect(drillGroups).toHaveLength(4);

    expect(drillGroups).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ country: null, itemIds: [drill.id], language: "pt" }),
        expect.objectContaining({ country: "BR", itemIds: [br.id], language: "pt" }),
        expect.objectContaining({ country: "PT", itemIds: [pt.id], language: "pt" }),
        expect.objectContaining({ country: "PT", itemIds: [en.id], language: "en" }),
      ]),
    );
  });

  it("writes a law's new drill in place of the flagged one and resolves its flag", async () => {
    const { drill, law } = await lawWithDependents();
    const notice = await noticeFor(law.id);

    const flag = foundRow(
      await db.query.contentReviewFlags.findFirst({
        where: { itemId: drill.id, noticeId: notice.id },
      }),
    );

    const { drillGroups } = await prepareFlaggedContent({ flagIds: [flag.id] });
    const [group] = drillGroups;

    if (!group) {
      throw new Error("No drill group");
    }

    const rewritten = await replaceFlaggedDrills({
      drills: [
        keyChecked({
          context: null,
          difficulty: "medium",
          format: "trueFalse",
          image: null,
          isTrue: true,
          misconception: null,
          reason: "O art. 13 fixa trinta dias para a posse.",
          reference: "Art. 13",
          statement: "A posse ocorrerá no prazo de trinta dias contados da publicação do ato.",
          visual: null,
        }),
      ],
      group,
      provenance: { ...PROVENANCE, generatedAt: new Date().toISOString(), runId: "drills-run" },
    });

    expect(rewritten).toBe(1);

    const [item, resolved] = await Promise.all([
      db.query.items.findFirst({ where: { id: drill.id } }).then(foundRow),
      db.query.contentReviewFlags.findFirst({ where: { id: flag.id } }).then(foundRow),
    ]);

    expect(item).toMatchObject({
      content: expect.objectContaining({ statement: expect.stringContaining("trinta dias") }),
      runId: "drills-run:0",
      sourceCitation: "Lei nº 8.112, Art. 13",
    });

    expect(resolved.status).toBe("rewritten");
  });

  it("keeps a failed rewrite open for admins and skips it on later daily sweeps", async () => {
    const { drill, law } = await lawWithDependents();
    const notice = await noticeFor(law.id);

    const flag = foundRow(
      await db.query.contentReviewFlags.findFirst({
        where: { itemId: drill.id, noticeId: notice.id },
      }),
    );

    const {
      drillGroups: [group],
    } = await prepareFlaggedContent({ flagIds: [flag.id] });

    if (!group) {
      throw new Error("No drill group");
    }

    await expect(
      replaceFlaggedDrills({
        drills: [],
        group,
        provenance: { ...PROVENANCE, generatedAt: new Date().toISOString() },
      }),
    ).resolves.toBe(0);

    const daily = await prepareFlaggedContent();

    expect(daily.drillGroups.flatMap((candidate) => candidate.itemIds)).not.toContain(drill.id);

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { id: flag.id } }).then(foundRow),
    ).resolves.toMatchObject({ rewriteFailedAt: expect.any(Date), status: "open" });

    const manual = await prepareFlaggedContent({ flagIds: [flag.id] });

    expect(manual.drillGroups.flatMap((candidate) => candidate.itemIds)).toContain(drill.id);
  });

  it("leaves drills on an article the new text dropped for admins", async () => {
    const { drill, law } = await lawWithDependents();

    await db
      .update(tables.sources)
      .set({ extractedText: "Art. 14. A posse depende de inspeção médica oficial e prévia." })
      .where(eq(tables.sources.id, law.id));

    const notice = await noticeFor(law.id);

    const flag = foundRow(
      await db.query.contentReviewFlags.findFirst({
        where: { itemId: drill.id, noticeId: notice.id },
      }),
    );

    await expect(prepareFlaggedContent({ flagIds: [flag.id] })).resolves.toMatchObject({
      drillGroups: [],
    });

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { id: flag.id } }).then(foundRow),
    ).resolves.toMatchObject({ rewriteFailedAt: expect.any(Date), status: "open" });
  });
});

describe("review flags in admin", () => {
  it("lets only admins dismiss a flag or start its rewrite", async () => {
    const { law } = await lawWithDependents();
    const notice = await noticeFor(law.id);

    const flag = foundRow(
      await db.query.contentReviewFlags.findFirst({ where: { noticeId: notice.id } }),
    );

    const [learner, admin] = await Promise.all([userFixture(), userFixture({ role: "admin" })]);

    mockSession(learner.id);

    await expect(dismissReviewFlagForAdmin(flag.id)).resolves.toStrictEqual({
      status: "forbidden",
    });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    const rewrite = () =>
      withApproval(key, (approval) => approveReviewFlagRewrite({ approval, flagId: flag.id }));

    await expect(approveReviewFlagRewrite({ flagId: flag.id })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(rewrite()).resolves.toStrictEqual({ flagId: flag.id, status: "ready" });

    await expect(dismissReviewFlagForAdmin(flag.id)).resolves.toStrictEqual({ status: "ready" });

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { id: flag.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "dismissed" });

    await expect(rewrite()).resolves.toStrictEqual({ status: "notFound" });
  });
});
