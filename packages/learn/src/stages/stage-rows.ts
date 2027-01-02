import { type GoalStageRow, type StageCloser } from "@zoonk/core/plans/stage-contract";

export type StageRow = Pick<
  GoalStageRow,
  | "askedOften"
  | "known"
  | "lastNumber"
  | "lessonsDone"
  | "lessonsTotal"
  | "number"
  | "picture"
  | "state"
  | "subject"
  | "title"
> & { closer: Pick<StageCloser, "kind" | "planItemId" | "state"> | null; id: number };

/** A row as a page sends it: a plan can have a thousand, so each says only what sets it apart. */
export type SentStageRow = Pick<StageRow, "id" | "number" | "title"> & Partial<StageRow>;

export function toSentStageRow({
  closer,
  id,
  lastNumber,
  lessonsDone,
  lessonsTotal,
  number,
  picture,
  state,
  subject,
  title,
  ...marks
}: StageRow): SentStageRow {
  return {
    ...marks,
    id,
    number,
    title,
    ...(closer && {
      closer: { kind: closer.kind, planItemId: closer.planItemId, state: closer.state },
    }),
    ...(lastNumber !== number && { lastNumber }),
    // Only the learner's own stage says how much of it is done.
    ...(state === "current" && { lessonsDone, lessonsTotal }),
    ...(picture && { picture }),
    ...(state !== "todo" && { state }),
    ...(subject && { subject }),
  };
}

export function readSentStageRow(row: SentStageRow): StageRow {
  return {
    closer: null,
    lastNumber: row.number,
    lessonsDone: 0,
    lessonsTotal: 0,
    picture: null,
    state: "todo",
    subject: null,
    ...row,
  };
}

/** One place on the line, in order: a stage (or a run of them) or what closes a group. */
export type StagePlace =
  | { isHere: boolean; isReached: boolean; kind: "stage"; stage: StageRow }
  | {
      closer: NonNullable<StageRow["closer"]>;
      isHere: boolean;
      isReached: boolean;
      kind: "closer";
      stage: StageRow;
    };

/** Where the learner stands: in their stage or in front of its closer. */
export type Here = { id: number; kind: StagePlace["kind"]; number: number };

/** Null once the learner is past everything. */
export function findHere(stages: readonly StageRow[]): Here | null {
  for (const { closer, id, number, state } of stages) {
    if (state === "current") {
      return { id, kind: "stage", number };
    }

    if (closer?.state === "current") {
      return { id, kind: "closer", number };
    }
  }

  return null;
}

/** Before a plan's first stage, for a plan nobody walked yet. */
export const NOWHERE_YET: Here = { id: 0, kind: "stage", number: 0 };

/**
 * The places of `stages`, all of the plan's or one subject's. The line is blue up to where the
 * learner stands in the whole plan, so a subject's list reaches as far as they've been.
 */
export function listStagePlaces({
  here,
  stages,
}: {
  here: Here | null;
  stages: readonly StageRow[];
}): StagePlace[] {
  const end = here ? here.number : Infinity;

  return stages.flatMap((stage): StagePlace[] => {
    const isOwn = here?.id === stage.id;

    const place: StagePlace = {
      isHere: isOwn && here.kind === "stage",
      isReached: stage.number <= end,
      kind: "stage",
      stage,
    };

    return stage.closer
      ? [
          place,
          {
            closer: stage.closer,
            isHere: isOwn && here.kind === "closer",
            isReached: stage.number < end || (isOwn && here.kind === "closer"),
            kind: "closer",
            stage,
          },
        ]
      : [place];
  });
}

/** Where a list opens: where the learner stands, or the first place after it when that isn't listed. */
export function findOpening(places: readonly StagePlace[]): StagePlace | undefined {
  return places.find(({ isHere }) => isHere) ?? places.find(({ isReached }) => !isReached);
}

/** Places past where the list opens that stay in sight: what comes next, on more than one screen. */
const SHOWN_AHEAD = 12;

/** Fewer than this aren't worth a press. */
const LEAST_FOLDED = 5;

/**
 * A plan can have hundreds of stages, and seeing them all is seeing how much is left. The ones far
 * past where the list opens wait behind one row, from a stage on, never from what closes one.
 */
export function foldFarPlaces({
  opening,
  places,
}: {
  opening: StagePlace | undefined;
  places: readonly StagePlace[];
}): { far: readonly StagePlace[]; near: readonly StagePlace[] } {
  const from = opening ? places.indexOf(opening) + SHOWN_AHEAD : places.length;
  const cut = places.findIndex(({ kind }, index) => index >= from && kind === "stage");

  return cut === -1 || places.length - cut < LEAST_FOLDED
    ? { far: [], near: places }
    : { far: places.slice(cut), near: places.slice(0, cut) };
}
