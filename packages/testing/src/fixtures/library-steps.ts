import { randomUUID } from "node:crypto";
import { type AnswerExplanation, type MediaAsset, type Step, countRows, prisma } from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance, jsonAttrs } from "./_utils/fixture-attrs";

const DEFAULT_STEP_CONTENT = { text: "Test step content", title: "Test step" };

/** Tests that create several steps in parallel should pass positions. */
export async function libraryStepFixture(
  attrs: FixtureAttrs<Step, "content" | "marks" | "stagedItem"> & Pick<Step, "lessonId">,
) {
  const position =
    attrs.position ?? (await countRows(prisma.orm.public.Step.where({ lessonId: attrs.lessonId })));

  return prisma.orm.public.Step.create({
    content: DEFAULT_STEP_CONTENT,
    kind: "explanation",
    ...fixtureProvenance(),
    ...jsonAttrs(attrs),
    position,
  });
}

export async function answerExplanationFixture(
  attrs: FixtureAttrs<AnswerExplanation> & ({ itemId: string } | { stepId: string }),
) {
  return prisma.orm.public.AnswerExplanation.create({
    explanation: "Test explanation of the mistake",
    language: "en",
    normalizedAnswer: `test answer ${randomUUID()}`,
    ...fixtureProvenance(),
    ...jsonAttrs(attrs),
  });
}

export async function mediaAssetFixture(attrs?: FixtureAttrs<MediaAsset, "scene">) {
  const key = randomUUID();

  return prisma.orm.public.MediaAsset.create({
    kind: "image",
    reuseKey: `test-media-${key}`,
    url: `https://example.test/media/${key}.webp`,
    ...fixtureProvenance(),
    ...jsonAttrs(attrs),
  });
}
