import { vi } from "vitest";
import { signInAs } from "../../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../../_test-utils/company-world";
// oxlint-disable-next-line import/no-namespace -- A spy needs the whole module.
import * as applying from "../../../content-fixes/_utils/apply-approved-fix";
import { type PublishAnswer, toPublishAnswer } from "../../changes/publish-answer";
import { undoBrandChanges } from "../../changes/publish-brand-changes";
import { type BrandLessonDetail } from "../get-brand-lesson";
import { press, readLesson } from "./lesson-draft";

/** What both people have in front of them: a lesson, and the screen or the question they work on. */
export type Base = { key: string; lesson: BrandLessonDetail; undo: () => Promise<PublishAnswer> };

type Draft = Omit<Parameters<typeof press>[0], "organizationId">;
export type Send = (draft: Draft) => Promise<PublishAnswer>;

export type Action = {
  act: (base: Base, who: string) => Promise<PublishAnswer>;
  /** What's true once it's live, for as long as nobody is told otherwise. */
  holds: (now: BrandLessonDetail, base: Base, who: string) => boolean;
};

/** One kind of thing in a lesson, with everything a person does to it. */
export type Kind = {
  actions: (send: Send) => Record<string, Action>;
  /** Puts that many in the lesson, so none finds what another case left. */
  add: (world: CompanyWorld, send: Send, count: number) => Promise<string[]>;
  /** The change one of them takes back. */
  change: (lesson: BrandLessonDetail, key: string) => Draft;
};

async function readBase({
  change,
  isUndone,
  key,
  send,
  world,
}: Pick<Kind, "change"> & {
  isUndone: boolean;
  key: string;
  send: Send;
  world: CompanyWorld;
}): Promise<Base> {
  const lesson = await readLesson(world);

  if (!isUndone) {
    return { key, lesson, undo: () => Promise.reject(new Error("Nothing to undo")) };
  }

  const answer = await send(change(lesson, key));

  return {
    key,
    lesson: await readLesson(world),
    undo: async () =>
      toPublishAnswer(
        await undoBrandChanges({
          input: { batchId: "batchId" in answer ? answer.batchId : null },
          organizationId: world.organizationId,
        }),
      ),
  };
}

/** Whether someone is told that what they did isn't all live. */
function isTold(answer: PublishAnswer): boolean {
  return answer.status === "changed" || ("kept" in answer && (answer.kept ?? []).length > 0);
}

type Press = () => Promise<PublishAnswer>;

/** The second press reads the lesson as the first left it, or read it just before the first went live. */
async function pressBoth(first: Press, second: Press, isAtOnce: boolean) {
  if (!isAtOnce) {
    return [await first(), await second()] as const;
  }

  const write = applying.applyFixesTogether;
  let heard: PublishAnswer | undefined;

  const race = vi.spyOn(applying, "applyFixesTogether").mockImplementationOnce(async (edit) => {
    heard = await first();
    return write(edit);
  });

  const answer = await second();
  race.mockRestore();
  return [heard, answer] as const;
}

/** What one of two people published that isn't there though nobody was told. */
async function findLostOf(
  { first, isBothUndo, second }: Record<"first" | "second", Action> & { isBothUndo: boolean },
  { base, isAtOnce, world }: { base: Base; isAtOnce: boolean; world: CompanyWorld },
): Promise<string[]> {
  const [heard, answer] = await pressBoth(
    () => first.act(base, "first"),
    () => second.act(base, "second"),
    isAtOnce,
  );

  const now = await readLesson(world);
  // Both can undo the same change, and one of them hears that someone did.
  const isLive = heard?.status === "published" || isBothUndo;

  return [
    ...(!isLive || answer.status === "invalid"
      ? [`answered ${heard?.status ?? "nothing"} and ${answer.status}`]
      : []),
    ...(first.holds(now, base, "first") ? [] : ["what the first published is gone"]),
    ...(isTold(answer) || second.holds(now, base, "second")
      ? []
      : ["what the second published is gone"]),
  ];
}

/**
 * Two people change the same thing from the same version of a lesson: the first does `name`, and
 * the second each action in turn. Answers what either published that isn't there and nobody was
 * told about.
 */
export async function findLost(
  { actions: read, add, change }: Kind,
  { isAtOnce, name }: { isAtOnce: boolean; name: string },
): Promise<string[]> {
  const world = await companyWorld();
  await signInAs(world.owner);

  const send: Send = (draft) => press({ ...draft, organizationId: world.organizationId });
  const actions = read(send);
  const first = actions[name];
  const seconds = Object.entries(actions);
  const keys = await add(world, send, seconds.length);
  const lost: string[] = [];

  if (!first) {
    throw new Error(`Nobody can ${name} it`);
  }

  for (const [index, [other, second]] of seconds.entries()) {
    const isUndone = name === "undo" || other === "undo";
    const isBothUndo = name === "undo" && other === "undo";

    // oxlint-disable-next-line no-await-in-loop -- Each pair works on the lesson the one before left.
    const base = await readBase({ change, isUndone, key: keys[index] ?? "", send, world });

    // oxlint-disable-next-line no-await-in-loop -- The same.
    const gone = await findLostOf({ first, isBothUndo, second }, { base, isAtOnce, world });
    lost.push(...gone.map((what) => `${other}: ${what}`));
  }

  return lost;
}
