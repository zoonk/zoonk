import "server-only";
import { type TeamsSituation, type TeamsTraining } from "@zoonk/db";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { findPictureIds } from "../../library/drawings/drawing-pictures";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { getLawPicture } from "../../requirements/law-pictures";
import { findLawCard } from "../../requirements/requirements";

/** A course, by the picture it was given or its law's, or a practice, by the ready one it came from. */
export type Pictured = Pick<TeamsTraining, "cardId" | "iconId"> | Pick<TeamsSituation, "readyId">;

/** What a course's or a practice's rows need for its picture, where a read picks its columns. */
export const PICTURED_TRAINING = { cardId: true, iconId: true } as const;
export const PICTURED_SITUATION = { readyId: true } as const;

type Maybe<Row> = Row | null | undefined;

function getName(row: Pictured): string | null {
  if ("readyId" in row) {
    return READY_SITUATIONS.find(({ id }) => id === row.readyId)?.picture ?? null;
  }

  const card = row.iconId === null && row.cardId ? findLawCard(row.cardId) : null;
  return card && getLawPicture(card);
}

export type FindPicture = (...rows: Maybe<Pictured>[]) => LessonIcon | null;

/** By the library's own names, for what our code names itself. */
export async function readNamedPictures<Name extends string>(
  names: readonly Name[],
): Promise<(name: Name) => LessonIcon | null> {
  const byName = await findPictureIds([...names]);
  const icons = await loadLessonIcons(Object.values(byName));
  const find = (name: Name) => icons.get(byName[name] ?? "") ?? null;
  return find;
}

/** The picture of the first of its rows that has one, all read at once. Null shows our own mark in its place. */
export async function readPictures(rows: readonly Maybe<Pictured>[]): Promise<FindPicture> {
  const known = rows.filter((row) => row !== null && row !== undefined);
  const byName = await findPictureIds(known.flatMap((row) => getName(row) ?? []));

  const toId = (row: Pictured) =>
    "iconId" in row && row.iconId ? row.iconId : byName[getName(row) ?? ""];

  const icons = await loadLessonIcons(known.flatMap((row) => toId(row) ?? []));

  const findFirst: FindPicture = (...asked) =>
    asked.flatMap((row) => (row && icons.get(toId(row) ?? "")) ?? [])[0] ?? null;

  return findFirst;
}
