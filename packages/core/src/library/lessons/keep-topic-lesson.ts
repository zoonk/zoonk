import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { createSkill } from "../skills/create-skill";
import { createLibraryLesson } from "./create-library-lesson";

const LESSON_MINUTES = 10;

const toPending = () => ({
  generatedAt: new Date(),
  model: "pending",
  promptVersion: "pending",
  runId: "pending",
});

/**
 * Internal: everyone's lesson on a topic no official item asks, to be written like any other. It's made from the
 * topic's name alone, and the same name, subject, age and language is the same lesson, whichever school asks.
 */
export async function keepTopicLesson({
  language,
  name,
  stage,
  subject: { key, name: subject },
}: {
  language: string;
  /** What a textbook calls it. Never a teacher's words. */
  name: string;
  stage: ContentStage | null;
  subject: { key: string; name: string };
}): Promise<string> {
  const topicKey = [key, stage ?? "all", normalizeString(name)].join(":");
  const description = `${subject}: ${name}`;

  const { skill } = await createSkill({
    description,
    example: null,
    identityKey: `school-topic-skill:${topicKey}`,
    language,
    level: "beginner",
    name,
    ownerId: null,
    provenance: toPending(),
    targetLanguage: null,
    teamId: null,
  });

  const { lesson } = await createLibraryLesson({
    description,
    estimatedMinutes: LESSON_MINUTES,
    homeChapterId: null,
    identityKey: `school-topic:${topicKey}`,
    language,
    level: "beginner",
    ownerId: null,
    provenance: toPending(),
    skillIds: [skill.id],
    stage,
    targetLanguage: null,
    title: name,
  });

  return lesson.id;
}
