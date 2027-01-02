import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { getSpeechClipKey } from "../../audio/speech-clip-key";

const BY_TEST = { model: "test", promptVersion: "test", runId: "test" };

async function makePicture(name: string): Promise<string> {
  const id = randomUUID();

  await db
    .insert(tables.mediaAssets)
    .values({
      ...BY_TEST,
      generatedAt: new Date(),
      id,
      kind: "image",
      mimeType: "image/webp",
      prompt: name,
      reuseKey: `test:${id}`,
      url: `https://pictures.example/${id}.webp`,
    });

  return id;
}

/**
 * A question somebody 6 hears, with its pictures and its voice. `swims` is what it asks about, so each has words of
 * its own and its clips are nobody else's.
 */
export async function makeHeardItem({
  isVoiced = true,
  skillId,
}: {
  isVoiced?: boolean;
  skillId: string;
}) {
  const [tag = ""] = randomUUID().split("-");
  const names = [`a duck ${tag}`, `a chair ${tag}`] as const;
  const lines = [`Which one swims, ${tag}?`, ...names, ...names.map((name) => `It's ${name}.`)];
  const pictures = await Promise.all(names.map((name) => makePicture(name)));

  if (isVoiced) {
    await db
      .insert(tables.mediaAssets)
      .values(
        lines.map((text) => ({
          ...BY_TEST,
          generatedAt: new Date(),
          kind: "audio" as const,
          language: "en",
          mimeType: "audio/mpeg",
          prompt: text,
          reuseKey: getSpeechClipKey({ language: "en", text }),
          url: `https://clips.example/${encodeURIComponent(text)}.mp3`,
        })),
      );
  }

  const { id } = await itemFixture({
    content: {
      context: null,
      fixedOrder: false,
      heard: { picture: null, words: null },
      image: null,
      options: names.map((name, index) => ({
        isCorrect: index === 0,
        misconception: null,
        picture: { alt: name, assetId: pictures[index] ?? null, prompt: name },
        reason: `It's ${name}.`,
        text: name,
      })),
      question: lines[0],
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    skillId,
    stage: "firstReaders",
  });

  return { id, names };
}

/** A lesson of everyone's that teaches the skill to children who don't read yet. */
export async function makeHeardLesson(skillId: string): Promise<void> {
  const { id: lessonId } = await libraryLessonFixture({
    contentStatus: "completed",
    stage: "firstReaders",
    visibility: "public",
  });

  await lessonSkillFixture({ lessonId, skillId });
}
