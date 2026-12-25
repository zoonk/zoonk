import { randomUUID } from "node:crypto";
import {
  type AnswerExplanation,
  type MediaAsset,
  type Step,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";

const DEFAULT_STEP_CONTENT = { text: "Test step content", title: "Test step" };

/** Tests that create several steps in parallel should pass positions. */
export async function libraryStepFixture(
  attrs: FixtureAttrs<Step, "content" | "marks" | "stagedItem"> & Pick<Step, "lessonId">,
) {
  const position =
    attrs.position ?? (await db.$count(tables.steps, eq(tables.steps.lessonId, attrs.lessonId)));

  return db
    .insert(tables.steps)
    .values({
      content: DEFAULT_STEP_CONTENT,
      kind: "explanation",
      ...fixtureProvenance(),
      ...attrs,
      position,
    })
    .returning()
    .then(foundRow);
}

export async function answerExplanationFixture(
  attrs: FixtureAttrs<AnswerExplanation> & ({ itemId: string } | { stepId: string }),
) {
  return db
    .insert(tables.answerExplanations)
    .values({
      explanation: "Test explanation of the mistake",
      language: "en",
      normalizedAnswer: `test answer ${randomUUID()}`,
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export async function mediaAssetFixture(attrs?: FixtureAttrs<MediaAsset, "scene">) {
  const key = randomUUID();

  return db
    .insert(tables.mediaAssets)
    .values({
      kind: "image",
      reuseKey: `test-media-${key}`,
      url: `https://example.test/media/${key}.webp`,
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
