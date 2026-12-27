import { type Filter } from "@zoonk/db";
import { type Place } from "../places/find-place";
import { type WritingStage } from "../places/writing-stages-schema";
import { type RubricRow, readAssignmentContent } from "../work/assignment-content";
import { getWorkFileName } from "../work/hand-in-task";
import { readPointLevels } from "./point-levels";

const YOUNGEST = 5;
const OLDEST = 7;

/** What the key of every list of stages starts with. */
export const EARLY_KEY = "early.";

/** A check of how each child writes. Its teacher made it for themselves, so nobody was given it. */
export const EARLY_CHECK = {
  givenById: { isNull: true },
  kind: "writing",
} satisfies Filter<"assignments">;

export function isEarlyWriter(age: number | null): boolean {
  return age !== null && age >= YOUNGEST && age <= OLDEST;
}

/** The stages of the language a class writes in, with a key no other list has, so only like is put with like. */
export function findStages({
  language,
  place: { earlyWriting },
}: {
  language: string;
  place: Pick<Place, "earlyWriting">;
}): { key: string; stages: WritingStage[] } | null {
  const { lists } = earlyWriting;
  const own = lists.find((list) => list.language === language);
  const stages = (own ?? lists.find((list) => list.language === null))?.stages;

  return stages
    ? { key: `${EARLY_KEY}${[language, ...stages.map(({ key }) => key)].join(".")}`, stages }
    : null;
}

/** The stages a key was made of, in whichever of these places has them still. */
export function findStagesOf(
  key: string,
  places: readonly Pick<Place, "earlyWriting">[],
): WritingStage[] | null {
  const [language = ""] = key.slice(EARLY_KEY.length).split(".");

  return (
    places.flatMap((place) => findStages({ language, place }) ?? []).find((one) => one.key === key)
      ?.stages ?? null
  );
}

type StagesRow = RubricRow & { key: string; stages: WritingStage[] };

function isStages(row: RubricRow | undefined): row is StagesRow {
  return Boolean(row?.key && row.stages);
}

/** The one point a check of early writing has. */
export function readStagesRow(content: unknown): StagesRow | null {
  const [row] = readAssignmentContent({ content, kind: "writing" }).rubric;
  return isStages(row) ? row : null;
}

type CheckedWork = {
  decision: unknown;
  fileUrls: string[];
  finishedAt: Date | null;
  id: string;
  personId: string;
  sentAt: Date | null;
  try: number;
};

export type StageCheck = {
  at: Date;
  isShown: boolean;
  /** From 1, the first stage. */
  level: number;
  personId: string;
  /** Of the page they wrote on, by its name. */
  photo: string | null;
  row: StagesRow;
  workId: string;
};

/** Each child's checks, the first one first. */
export function listStageChecks(
  checks: readonly { content: unknown; createdAt: Date; works: readonly CheckedWork[] }[],
): StageCheck[] {
  return checks
    .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .flatMap(({ content, createdAt, works }) => {
      const row = readStagesRow(content);

      if (!row) {
        return [];
      }

      const levels = readPointLevels({ rowId: row.id, works });

      return works.flatMap(({ fileUrls: [photo], finishedAt, id, personId, sentAt }) => {
        const level = levels.get(personId);

        return level
          ? [
              {
                at: finishedAt ?? createdAt,
                isShown: sentAt !== null,
                level,
                personId,
                photo: photo ? getWorkFileName(photo) : null,
                row,
                workId: id,
              },
            ]
          : [];
      });
    });
}

export const CHECKED_WORK = {
  columns: {
    decision: true,
    enrollmentId: true,
    fileUrls: true,
    finishedAt: true,
    id: true,
    personId: true,
    sentAt: true,
    try: true,
  },
} as const;
