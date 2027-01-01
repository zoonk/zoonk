import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type AssembledLesson } from "../../../library/drawings/assemble-drawn-lesson";
import { type DrawingBook } from "../../../library/drawings/drawing-contract";
import { isSameScreen } from "../../../library/drawings/same-screen";
import { STEP_CONTRACT_VERSION } from "../../../library/steps/contract/step-contract";
import { type FixScope } from "../../_utils/fix-scope";
import { toOriginId } from "../../_utils/origin-id";
import { type ProposedDrawing, toJson } from "../../_utils/resolved-change";
import { checkScreenReferences } from "./references";
import { type Written } from "./resolve-screens";
import { type Screen, type ScreenSnapshot } from "./schema";
import { type ScreenLesson } from "./snapshot";

/** A lesson drawn and written again, as its next version, which passed every check before this. */
export type Redrawn = {
  after: Omit<ScreenSnapshot, "version">;
  /** The version it was made from. */
  base: number;
  /** Left out when it's prepared again, since proposing saved it. */
  drawing?: ProposedDrawing;
  from: (string | null)[];
};

type NewScreen = AssembledLesson["screens"][number];

/** Screens of one group take each other's place in order: the second case is still the second case. */
function groupOf({ content, kind }: { content: unknown; kind: string }): string {
  const drawn = isJsonObject(content) ? getString(content.drawn, "kind") : null;
  return kind === "explanation" && drawn ? `${kind} ${drawn}` : kind;
}

function pairWith(before: readonly Screen[], screens: readonly NewScreen[]): (Screen | null)[] {
  const waiting = Map.groupBy(before, (screen) => groupOf(screen));
  return screens.map((screen) => waiting.get(groupOf(screen))?.shift() ?? null);
}

function toContent(made: object): Screen["content"] {
  const content = toJson(made);

  if (!isJsonObject(content)) {
    throw new Error("A drawn screen's content is an object");
  }

  return content;
}

type Remade = AssembledLesson & {
  before: ScreenSnapshot;
  previousBook: DrawingBook;
  /** What the lesson teaches, for one with no screen yet to say it. */
  skillIds?: readonly string[];
};

/**
 * Whether a learner would get the lesson they get now. What was sent can't say: the same program and
 * words come out different once the code that packs them has changed.
 */
export function isLessonAsItIs({
  before,
  drawing: { book },
  previousBook,
  screens,
  summary,
}: Remade): boolean {
  return (
    isJsonObject(before.summary) &&
    isSameScreen(
      { book, content: toContent(summary) },
      { book: previousBook, content: before.summary },
    ) &&
    screens.length === before.screens.length &&
    before.screens.every((old, position) => {
      const made = screens[position];

      return (
        made?.kind === old.kind &&
        isSameScreen(
          { book, content: toContent(made.content) },
          { book: previousBook, content: old.content },
        )
      );
    })
  );
}

/**
 * The lesson's next version. A screen that says and shows what it did keeps what was written about
 * it, and is the same screen for whoever approves the rest.
 */
export function toRedrawn({
  before,
  drawing,
  previousBook,
  screens,
  skillIds = [],
  summary,
}: Remade): Redrawn {
  const was = pairWith(before.screens, screens);
  const [first] = before.screens;

  const after = screens.map(({ content: made, ideaIndex, kind }, position): Screen => {
    const old = was[position] ?? null;
    const content = toContent(made);

    const isSame =
      old !== null &&
      isSameScreen({ book: drawing.book, content }, { book: previousBook, content: old.content });

    return {
      content,
      contractVersion: STEP_CONTRACT_VERSION,
      id: randomUUID(),
      itemId: null,
      kind,
      marks:
        ideaIndex === null
          ? null
          : { example: null, iconId: null, iconPending: false, ideaIndex, underline: null },
      mediaAssetId: null,
      optionPictures: [],
      originId: old && toOriginId(old),
      pictureAvailableAt: null,
      pictureRedraws: 0,
      pictureRemovedAt: null,
      position,
      provenance: isSame ? old.provenance : null,
      sentenceId: null,
      skillId: (old ?? first)?.skillId ?? skillIds[0] ?? null,
      sourceId: old?.sourceId ?? null,
      sourcePage: old?.sourcePage ?? null,
      sources: (old ?? first)?.sources ?? [],
      wordId: null,
    };
  });

  return {
    after: { screens: after, sentences: [], summary: toJson(summary), words: [] },
    base: before.version,
    drawing,
    from: was.map((old) => old?.id ?? null),
  };
}

export async function resolveRedrawn(
  db: TransactionClient,
  {
    id,
    lesson,
    redrawn: { after, base, from },
    scope,
    version,
  }: {
    id: string;
    lesson: ScreenLesson & { teamOnly: boolean };
    redrawn: Redrawn;
    scope: FixScope;
    version: number;
  },
): Promise<{ problems: string[]; written: Written }> {
  const { before, teamOnly } = lesson;

  const problems =
    base === before.version
      ? []
      : [`version: the lesson is at ${String(before.version)} now. Get it again.`];

  const written: Written = {
    after: { ...after, version },
    effects: [],
    from,
    id,
    media: [],
    model: "Lesson",
    newItems: [],
    op: "setScreens",
    proposal: null,
  };

  await checkScreenReferences(db, { ...written, before, problems, scope, teamOnly });
  return { problems, written };
}
