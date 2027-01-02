import "server-only";
import { askSchool } from "../access/run-school-capability";
import { followsItem, readLibraryItem } from "../library/teaching-tracks";
import { type TeachingTrack, listTeaching } from "./list-teaching";
import { readOwnVersions } from "./own-versions";
import { findFreeTime } from "./teaching-days";

const DAYS_AHEAD = 21;

/** A class of theirs that could have the same plan next. */
export type NextClass = {
  className: string;
  classSubjectId: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  /** The version they made, when this plan is one. */
  versionId: string | null;
};

/**
 * Whichever of their other classes still needs this item: at the school on screen before any other, and then the
 * one that's free first. Somebody who began alone keeps that space, and it's the new school's classes they mean.
 */
export async function getNextClass({
  classSubjectId,
  itemId,
  schoolId,
  sessionId,
}: {
  classSubjectId: string;
  itemId: string;
  /** The school on screen. */
  schoolId: string;
  sessionId: string;
}): Promise<NextClass | null> {
  "use cache: private";

  const [teaching, item, versions] = await Promise.all([
    askSchool(listTeaching, { range: { days: DAYS_AHEAD, kind: "ahead" } }),
    readLibraryItem({ ask: askSchool, itemId, schoolId }),
    readOwnVersions(itemId),
  ]);

  if (teaching.status !== "ready" || item.status !== "ready") {
    return null;
  }

  const needsIt = (track: TeachingTrack) =>
    track.classSubjectId !== classSubjectId &&
    followsItem(item.data, track) &&
    !track.planned.some(({ itemIds, taughtItemIds }) =>
      [...itemIds, ...taughtItemIds].includes(itemId),
    );

  const free = teaching.data.tracks.flatMap((track) => {
    const time = needsIt(track) ? findFreeTime(track) : null;
    return time ? [{ isHere: track.schoolId === schoolId, time, track }] : [];
  });

  const [next] = free.toSorted(
    (a, b) => Number(b.isHere) - Number(a.isHere) || a.time.day.localeCompare(b.time.day),
  );

  return next
    ? {
        className: next.track.className,
        classSubjectId: next.track.classSubjectId,
        gradeKey: next.track.isOneOfSeveral ? next.track.gradeKey : null,
        versionId: versions.some((one) => one.sessionId === sessionId) ? sessionId : null,
      }
    : null;
}
