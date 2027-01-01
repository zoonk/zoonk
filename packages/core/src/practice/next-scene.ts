import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { tables } from "@zoonk/db";
import { getFirstName } from "@zoonk/utils/first-name";
import { matching } from "../teams/access/matching";
import { type PracticeReads, findUnspoken } from "./_utils/find-unspoken";
import { pickOtherName } from "./_utils/other-names";
import { pickScene } from "./scene";

function escape(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

function rename({ from, text, to }: { from: string; text: string; to: string }): string {
  const called = getFirstName(from);
  // "Dona Célia" is also just "Célia".
  const names = [called, called.split(" ").at(-1) ?? called].map((name) => escape(name)).join("|");
  const alone = new RegExp(String.raw`(?<!\p{L})(?:${names})(?!\p{L})`, "gu");
  return text.replaceAll(from, () => to).replaceAll(alone, () => getFirstName(to));
}

/**
 * Somebody new comes about the same thing after the first time, so what's remembered is how to do it, never
 * Diane.
 */
export function pickNextScene({
  language,
  page,
  timesBefore,
}: {
  language: string;
  page: PracticePage;
  timesBefore: number;
}): PracticeScene {
  const scene = pickScene({ page, timesBefore });
  const { name } = scene.person;
  const other = pickOtherName({ gender: scene.person.gender, language, timesBefore });

  if (!other) {
    return scene;
  }

  const to = name.includes(" ") || other.split(" ").length === 1 ? other : getFirstName(other);
  const say = (text: string) => rename({ from: name, text, to });
  const { about, age, gender, relation } = scene.person;

  return {
    ...scene,
    cues: scene.cues.map(({ moment, reply }) => ({ moment: say(moment), reply: say(reply) })),
    goals: scene.goals.map((goal) => say(goal)),
    hides: say(scene.hides),
    limit: say(scene.limit),
    offer: say(scene.offer),
    opening: say(scene.opening),
    // Somebody else has a face of their own.
    person: { about, age, gender, name: to, relation },
    story: say(scene.story),
    title: say(scene.title),
    wants: say(scene.wants),
    worse: scene.worse.map((item) => say(item)),
  };
}

export async function countTimes(
  reads: PracticeReads,
  which: { situationId?: string } = {},
): Promise<number> {
  const unspoken = await findUnspoken(reads, which);

  return reads.db.$count(
    tables.practiceRuns,
    matching.practiceRuns({
      ...which,
      copiedFromId: { isNull: true },
      ...(unspoken && { id: { ne: unspoken.id } }),
    }),
  );
}
