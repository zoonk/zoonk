import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { type JsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { edited, keep, readLesson } from "./_test-utils/lesson-draft";
import { type Action, type Base, type Kind, type Send, findLost } from "./_test-utils/two-people";
import { type BrandLessonDetail } from "./get-brand-lesson";

type Pair = { id: string; left: string; right: string; why?: string };

function toPairs(content: JsonObject): Pair[] {
  return (content.fields as { pairs: Pair[] }).pairs;
}

function matching(prompt: JsonObject[string] | undefined, pairs: readonly Pair[]): JsonObject {
  const { matchPairs } = activityContentFixtures;
  return { ...matchPairs, fields: { pairs }, prompt } as unknown as JsonObject;
}

const COUNTRIES = [
  { id: crypto.randomUUID(), left: "France", right: "Paris" },
  { id: crypto.randomUUID(), left: "Italy", right: "Rome" },
];

const JAPAN = { id: crypto.randomUUID(), left: "Japan", right: "Tokyo" };

function screenOf({ key }: Base, { screens }: BrandLessonDetail) {
  return screens.find((screen) => screen.key === key);
}

function pairsOf(now: BrandLessonDetail, base: Base): Pair[] {
  const screen = screenOf(base, now);
  return screen ? toPairs(screen.content) : [];
}

function onScreen(send: Send): Record<string, Action> {
  const write =
    (change: (content: JsonObject, who: string) => JsonObject): Action["act"] =>
    (base, who) =>
      send({
        lesson: base.lesson,
        list: base.lesson.screens.map((screen) =>
          screen.key === base.key ? edited(screen, change(screen.content, who)) : keep(screen),
        ),
      });

  return {
    answer: {
      act: ({ key, lesson }, who) =>
        send({
          answers: [
            {
              asked: { kind: "buddy", suggestion: "example" },
              placeId: key,
              text: `${who} answered`,
              was: null,
            },
          ],
          lesson,
        }),
      holds: (now, base, who) =>
        (screenOf(base, now)?.savedAnswers ?? []).some(({ text }) => text === `${who} answered`),
    },
    delete: {
      act: ({ key, lesson }) =>
        send({
          lesson,
          list: lesson.screens.filter((row) => row.key !== key).map((row) => keep(row)),
        }),
      holds: (now, base) => !screenOf(base, now),
    },
    edit: {
      act: write((content, who) => ({ ...content, prompt: `${who} prompt` })),
      holds: (now, base, who) => screenOf(base, now)?.content.prompt === `${who} prompt`,
    },
    explain: {
      act: write((content, who) =>
        matching(
          content.prompt,
          toPairs(content).map((pair) =>
            pair.left === "France" ? { ...pair, why: `${who} explained` } : pair,
          ),
        ),
      ),
      holds: (now, base, who) =>
        pairsOf(now, base).every(
          ({ left, why }) => (why === `${who} explained`) === (left === "France"),
        ) && pairsOf(now, base).some(({ left }) => left === "France"),
    },
    move: {
      act: ({ key, lesson }, who) => {
        const rest = lesson.screens.filter((row) => row.key !== key).map((row) => keep(row));
        return send({ lesson, list: rest.toSpliced(who === "first" ? 0 : 1, 0, { id: key }) });
      },
      holds: ({ screens }, { key, lesson }, who) => {
        const at = (name?: string) => screens.findIndex((row) => row.key === name);
        const [opening, next] = lesson.screens;

        return (
          at(key) === -1 ||
          (who === "first"
            ? at(key) < at(opening?.key)
            : at(key) > at(opening?.key) && at(key) < at(next?.key))
        );
      },
    },
    replace: {
      act: write((content, who) =>
        matching(content.prompt, [
          ...toPairs(content).filter(({ left }) => left !== "France"),
          { id: crypto.randomUUID(), left: `${who} Peru`, right: `${who} Lima` },
        ]),
      ),
      holds: (now, base, who) => {
        const lefts = new Set(pairsOf(now, base).map(({ left }) => left));
        return lefts.has(`${who} Peru`) && !lefts.has("France");
      },
    },
    undo: {
      act: ({ undo }) => undo(),
      holds: (now, base) =>
        screenOf(base, now)?.content.prompt === "Old prompt" &&
        pairsOf(now, base).every(({ left }) => left !== "Japan"),
    },
  };
}

const SCREEN: Kind = {
  actions: onScreen,
  add: async (world, send, count) => {
    const lesson = await readLesson(world);

    const added = Array.from({ length: count }, () => ({
      content: matching("Old prompt", COUNTRIES),
      key: crypto.randomUUID(),
      kind: "activity" as const,
      pictureId: null,
    }));

    await send({ lesson, list: [...lesson.screens.map((screen) => keep(screen)), ...added] });
    return added.map(({ key }) => key);
  },
  change: (lesson, key) => ({
    lesson,
    list: lesson.screens.map((screen) =>
      screen.key === key
        ? edited(screen, matching("New prompt", [...toPairs(screen.content), JAPAN]))
        : keep(screen),
    ),
  }),
};

const NAMES = ["answer", "delete", "edit", "explain", "move", "replace", "undo"];

describe("two people changing one screen from the same version of its lesson", () => {
  it.each(NAMES)("loses nothing unsaid after someone else did this: %s", async (name) => {
    await expect(findLost(SCREEN, { isAtOnce: false, name })).resolves.toStrictEqual([]);
  });

  it.each(NAMES)("loses nothing unsaid while someone else does this: %s", async (name) => {
    await expect(findLost(SCREEN, { isAtOnce: true, name })).resolves.toStrictEqual([]);
  });
});
