import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type OwnDb } from "../teams/access/own-db";
import { pickOtherName } from "./_utils/other-names";
import { pickScene } from "./scene";

/** A first name somebody already goes by, such as Rafa, gets a first name back. */
function toFirst(name: string): string {
  return name.split(" ")[0] ?? name;
}

function escape(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

function rename({ from, text, to }: { from: string; text: string; to: string }): string {
  const alone = new RegExp(String.raw`(?<!\p{L})${escape(toFirst(from))}(?!\p{L})`, "gu");
  return text.replaceAll(from, () => to).replaceAll(alone, () => toFirst(to));
}

/**
 * The conversation as somebody meets it next: another secret each time, and after the first time another person
 * too. Somebody new comes about the same thing, so what's remembered is how to do it, never Diane.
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

  const to = name.includes(" ") || other.split(" ").length === 1 ? other : toFirst(other);
  const say = (text: string) => rename({ from: name, text, to });

  return {
    ...scene,
    cues: scene.cues.map(({ moment, reply }) => ({ moment: say(moment), reply: say(reply) })),
    goals: scene.goals.map((goal) => say(goal)),
    hides: say(scene.hides),
    limit: say(scene.limit),
    offer: say(scene.offer),
    opening: say(scene.opening),
    person: { ...scene.person, name: to },
    story: say(scene.story),
    title: say(scene.title),
    wants: say(scene.wants),
    worse: scene.worse.map((item) => say(item)),
  };
}

/** How many times they started this one. Going back into a moment isn't another time. */
export function countTimes(db: OwnDb, situationId: string): Promise<number> {
  return db.practiceRun.count({ where: { copiedFromId: null, situationId } });
}
