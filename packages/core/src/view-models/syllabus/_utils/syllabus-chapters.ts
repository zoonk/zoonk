import { getFarTopicSkill, sumPlannedLessons } from "../../../plans/_utils/stand-in-lessons";
import { isWritingItem } from "../../../plans/path/plan-item-rules";
import { type SyllabusChapter } from "../syllabus-contract";
import { getSubjectProgress, uniquePlanItems } from "./subject-progress";
import { type SyllabusItem, type SyllabusSkill } from "./syllabus-input";

export type KeyedChapter = SyllabusChapter & { key: string };

/** Unwritten lessons get their own skill row instead of inflating the first chapter that teaches the skill. */
export function chapterKeyOf(item: SyllabusItem): string {
  return item.chapterId ?? `skill:${item.skillId ?? item.titleSnapshot}`;
}

function getChapterState({
  done,
  key,
  nextKey,
}: {
  done: boolean;
  key: string;
  nextKey: string | null;
}): SyllabusChapter["state"] {
  if (done) {
    return "done";
  }

  return key === nextKey ? "current" : "upcoming";
}

type UnnumberedChapter = Omit<KeyedChapter, "position">;

function buildChapters({
  chapterTitles,
  items,
  nextKey,
  skillNames,
  taughtSkillIds,
}: {
  chapterTitles: ReadonlyMap<string, string>;
  items: readonly SyllabusItem[];
  nextKey: string | null;
  skillNames: ReadonlyMap<string, string>;
  taughtSkillIds: ReadonlySet<string>;
}): KeyedChapter[] {
  const keys = [...new Set(items.map((item) => chapterKeyOf(item)))];

  const chapters = keys.flatMap((key): UnnumberedChapter[] => {
    const inChapter = items.filter((item) => chapterKeyOf(item) === key);
    const written = inChapter.find((item) => item.chapterId);
    const [first] = inChapter;

    if (!first) {
      return [];
    }

    const { lessonsDone, lessonsKnown, lessonsTotal } = getSubjectProgress(inChapter);
    const done = lessonsDone + lessonsKnown === lessonsTotal;
    const standInTitle = first.skillId ? skillNames.get(first.skillId) : undefined;
    const writing = !written && isWritingItem(first) && !done;

    const far = writing && key !== nextKey;

    return [
      {
        chapterId: written?.chapterId ?? null,
        far,
        key,
        known: lessonsKnown === lessonsTotal,
        lessonsDone: lessonsDone + lessonsKnown,
        ...(lessonsKnown > 0 && { lessonsKnown }),
        lessonsTotal,
        plannedLessons: writing ? sumPlannedLessons(inChapter) : null,
        skillId: getFarTopicSkill({ far, skillIds: [first.skillId], taughtSkillIds }),
        state: getChapterState({ done, key, nextKey }),
        title: written?.chapterId
          ? chapterTitles.get(written.chapterId) || written.titleSnapshot
          : standInTitle || first.titleSnapshot,
        writing,
      },
    ];
  });

  return chapters.map((chapter, index) => ({ ...chapter, position: index + 1 }));
}

type ChapterFacts = Omit<Parameters<typeof buildChapters>[0], "items">;

/**
 * A chapter can teach skills of several subjects. It's listed once, whole, under the subject most
 * of its lessons teach (the first on a tie), while each subject still counts its own lessons and
 * its topics link to the chapter wherever it's listed, their own subject's first.
 */
export function listSubjectChapters<Subject extends { own: readonly SyllabusItem[] }>({
  chapters: facts,
  subjects,
}: {
  chapters: ChapterFacts;
  subjects: readonly Subject[];
}): (Subject & { chapters: KeyedChapter[]; linked: KeyedChapter[] })[] {
  const counts = subjects.flatMap((subject, index) =>
    [...Map.groupBy(uniquePlanItems(subject.own), (item) => chapterKeyOf(item))].map(
      ([key, list]) => ({ count: list.length, index, key }),
    ),
  );

  const homes = new Map(
    counts
      .toSorted((first, second) => first.count - second.count || second.index - first.index)
      .map(({ index, key }) => [key, index]),
  );

  const all = uniquePlanItems(subjects.flatMap((subject) => subject.own));

  const listed = subjects.map((_, index) =>
    buildChapters({
      ...facts,
      items: all.filter((item) => homes.get(chapterKeyOf(item)) === index),
    }),
  );

  return subjects.map((subject, index) => {
    const chapters = listed[index] ?? [];
    const elsewhere = listed.flatMap((list, other) => (other === index ? [] : list));

    return { ...subject, chapters, linked: [...chapters, ...elsewhere] };
  });
}

export function withoutKey({ key: _key, ...chapter }: KeyedChapter): SyllabusChapter {
  return chapter;
}

export function getItemAreas({
  items,
  skills,
}: {
  items: readonly SyllabusItem[];
  skills: readonly SyllabusSkill[];
}): (item: SyllabusItem) => string | null {
  const skillAreas = new Map(skills.map((skill) => [skill.skillId, skill.area]));

  const areaOf = (item: SyllabusItem) =>
    item.subject?.area ?? (item.skillId ? skillAreas.get(item.skillId) : undefined);

  const chapterAreas = new Map(
    items
      .flatMap((item) => {
        const area = areaOf(item);
        return item.chapterId && area ? [[item.chapterId, area] as const] : [];
      })
      .toReversed(),
  );

  return function itemArea(item) {
    return areaOf(item) ?? (item.chapterId ? chapterAreas.get(item.chapterId) : undefined) ?? null;
  };
}
