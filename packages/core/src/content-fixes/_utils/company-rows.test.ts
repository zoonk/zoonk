import { randomUUID } from "node:crypto";
import { type LibraryVisibility, db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
  mediaAssetFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";
import { beforeAll, describe, expect, it } from "vitest";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { companyRowProblem, findTeamIds } from "./company-rows";

/** One of every kind of row a company's lesson uses. Only the lesson and its question name the company. */
async function lessonWithEverything(organizationId: string, visibility: LibraryVisibility) {
  const [library, lesson, skill, picture, optionPicture, readSource, quotedSource] =
    await Promise.all([
      brandSiteFixture(),
      libraryLessonFixture({ organizationId, visibility }),
      skillFixture(),
      mediaAssetFixture(),
      mediaAssetFixture(),
      sourceFixture(),
      sourceFixture(),
    ]);

  const lessonId = lesson.id;
  const libraryId = library.organization.id;

  const [item, word, sentence] = await Promise.all([
    itemFixture({ organizationId, skillId: skill.id, teamOnly: visibility === "private" }),
    wordFixture({ organizationId: libraryId }),
    sentenceFixture({ organizationId: libraryId }),
  ]);

  const step = await libraryStepFixture({
    itemId: item.id,
    lessonId,
    mediaAssetId: picture.id,
    sourceId: quotedSource.id,
  });

  const written = { model: "test", promptVersion: "test", runId: "test" };
  const taught = { ...written, lessonId, position: 0, translation: "test" };

  const [explanation, buddyAnswer] = await Promise.all([
    answerExplanationFixture({ model: COMPANY_WRITER, stepId: step.id }),
    db
      .insert(tables.tutorSharedAnswers)
      .values({
        ...written,
        answer: "test",
        question: "test",
        stepId: step.id,
        suggestion: "simpler",
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.stepOptionPictures)
      .values({ mediaAssetId: optionPicture.id, optionId: "first", stepId: step.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonSources)
      .values({ lessonId, sourceId: readSource.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonSkills)
      .values({ lessonId, skillId: skill.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonWords)
      .values({ ...taught, wordId: word.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonSentences)
      .values({ ...taught, explanation: "test", sentenceId: sentence.id })
      .returning()
      .then(foundRow),
  ]);

  return {
    "a picture an answer shows": optionPicture.id,
    "a picture on a screen": picture.id,
    "a question": item.id,
    "a screen": step.id,
    "a sentence": sentence.id,
    "a skill": skill.id,
    "a source a screen quotes": quotedSource.id,
    "a source the lesson read": readSource.id,
    "a word": word.id,
    "an answer of the buddy's": buddyAnswer.id,
    "an answer's explanation": explanation.id,
    "the lesson": lessonId,
  };
}

type Rows = Awaited<ReturnType<typeof lessonWithEverything>>;

const KINDS = [
  "a picture an answer shows",
  "a picture on a screen",
  "a question",
  "a screen",
  "a sentence",
  "a skill",
  "a source a screen quotes",
  "a source the lesson read",
  "a word",
  "an answer of the buddy's",
  "an answer's explanation",
  "the lesson",
] as const satisfies readonly (keyof Rows)[];

describe("rows a company reaches through a lesson", () => {
  let organizationId: string;
  let otherId: string;
  let publicRows: Rows;
  let teamRows: Rows;

  beforeAll(async () => {
    const [own, other] = await Promise.all([brandSiteFixture(), brandSiteFixture()]);
    organizationId = own.organization.id;
    otherId = other.organization.id;

    [publicRows, teamRows] = await Promise.all([
      lessonWithEverything(organizationId, "public"),
      lessonWithEverything(organizationId, "private"),
    ]);
  });

  it.each(KINDS)(
    "keeps %s of a team-only lesson from a tool that can't see the team",
    async (kind) => {
      const tool = { organizationId, seesTeam: false };
      const team = { organizationId, seesTeam: true };
      const id = teamRows[kind];
      const unknown = randomUUID();
      const refused = await companyRowProblem(db, unknown, tool);

      // The same words as for an id that doesn't exist, so asking tells nothing.
      await expect(companyRowProblem(db, id, tool)).resolves.toBe(refused?.replace(unknown, id));

      await expect(companyRowProblem(db, id, team)).resolves.toBeNull();
      await expect(companyRowProblem(db, publicRows[kind], tool)).resolves.toBeNull();

      await expect(
        companyRowProblem(db, publicRows[kind], { organizationId: otherId, seesTeam: true }),
      ).resolves.not.toBeNull();
    },
  );

  it("keeps a team's topic from a tool once no lesson teaches it", async () => {
    const topic = await skillFixture({ organizationId, visibility: "private" });
    const tool = { organizationId, seesTeam: false };

    await expect(companyRowProblem(db, topic.id, tool)).resolves.not.toBeNull();

    await expect(findTeamIds(db, topic.id, { organizationId })).resolves.toStrictEqual(
      new Set([topic.id]),
    );
  });

  it("tells which of them only the team sees", async () => {
    const named = [Object.values(publicRows), Object.values(teamRows)];

    await expect(findTeamIds(db, named, { organizationId })).resolves.toStrictEqual(
      new Set(Object.values(teamRows)),
    );
  });
});
