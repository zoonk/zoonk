import { type SharedExams } from "../../../plans/_utils/shared-exams";
import { getSubjectMastery, getSubjectPreparation } from "../../../preparation/section-preparation";
import {
  type NotPlannedReason,
  type SyllabusSubject,
  type SyllabusView,
} from "../syllabus-contract";
import { getDisplayWeights } from "./display-weights";
import { getSubjectProgress } from "./subject-progress";
import { chapterKeyOf, getItemAreas, listSubjectChapters, withoutKey } from "./syllabus-chapters";
import {
  type SyllabusInput,
  type SyllabusItem,
  type SyllabusSkill,
  hasSyllabusNotice,
} from "./syllabus-input";
import {
  draftSubjects,
  getShortName,
  listAreas,
  matchWrittenParts,
  statesEveryWeight,
  toKeys,
} from "./syllabus-subjects";
import {
  buildTopic,
  getNotPlannedReason,
  indexTopicSkills,
  namesAnyTopic,
  readWrittenTest,
  withHeadingStatuses,
  withoutQuestions,
} from "./syllabus-topics";

function getSharedWith({
  areas,
  shared,
}: {
  areas: readonly string[];
  shared?: SharedExams;
}): string[] {
  const goalIds = new Set(areas.flatMap((area) => shared?.areas.get(area) ?? []));
  return (shared?.exams ?? []).flatMap((exam) => (goalIds.has(exam.goalId) ? [exam.goalId] : []));
}

/** Count each plan item once across subjects, including tested-out items covering multiple skills. */
function sumPlannedLessons(items: readonly SyllabusItem[]): SyllabusView["lessons"] {
  const { lessonsDone, lessonsKnown, lessonsTotal } = getSubjectProgress(items);
  return { done: lessonsDone + lessonsKnown, known: lessonsKnown, total: lessonsTotal };
}

/** Why a subject can be out of the plan while the exam still tests it, so the goal counts it. */
const COUNTED_OUT = new Set<NotPlannedReason>(["pastBasics", "skippedBase"]);

/** Excluded subjects show preparation only while their weighted sections still contribute to the goal. */
function measureSubject({
  areas,
  notPlannedReason,
  sections,
}: {
  areas: readonly string[];
  notPlannedReason: NotPlannedReason | null;
  sections: SyllabusInput["sections"];
}): Pick<SyllabusSubject, "mastery" | "preparation"> {
  if (!sections) {
    return { mastery: null, preparation: null };
  }

  if (!notPlannedReason) {
    return {
      mastery: getSubjectMastery({ areas, sections }),
      preparation: getSubjectPreparation({ areas, sections }) ?? 0,
    };
  }

  const counted = COUNTED_OUT.has(notPlannedReason)
    ? sections.filter((section) => areas.includes(section.section) && section.weight > 0)
    : [];

  if (counted.length === 0) {
    return { mastery: null, preparation: null };
  }

  return {
    mastery: getSubjectMastery({ areas, sections: counted }),
    preparation: getSubjectPreparation({ areas, sections: counted }),
  };
}

function listHeldExtras({
  extraIds,
  items,
}: {
  extraIds: ReadonlySet<string>;
  items: readonly SyllabusItem[];
}): Set<string> {
  return new Set(
    items.flatMap((item) =>
      (item.status === "todo" || item.status === "done") &&
      item.skillId &&
      extraIds.has(item.skillId)
        ? [item.skillId]
        : [],
    ),
  );
}

/** How the plan covers a subject: what keeps it out, and whether each of its topics says how far it is. */
function readCoverage({
  draft,
  extra,
  input,
  mapped,
  own,
  ownSkills,
  skillsByTopic,
}: {
  draft: { areas: readonly string[]; topics: readonly string[]; writtenPart: string | null };
  extra: boolean;
  input: SyllabusInput;
  mapped: boolean;
  own: readonly SyllabusItem[];
  ownSkills: readonly SyllabusSkill[];
  skillsByTopic: ReturnType<typeof indexTopicSkills>;
}) {
  const skipped =
    draft.areas.length > 0 && draft.areas.every((area) => input.skippedAreas.includes(area));

  // Practiced by writing answers alone, so no topic of it is studied or missing.
  const isWrittenTest =
    draft.writtenPart !== null && !skipped && ownSkills.every((skill) => skill.written);

  const toLearn = ownSkills.filter((skill) => !input.knownSkillIds.has(skill.skillId));

  return {
    notPlannedReason: isWrittenTest
      ? null
      : getNotPlannedReason({
          hasItems: own.length > 0,
          hasSkills: ownSkills.length + own.length > 0,
          known: toLearn.length === 0,
          pastBasics: toLearn.every((skill) => input.pastBasicsSkillIds.has(skill.skillId)),
          skipped,
          skippedBase: toLearn.every((skill) => input.skippedBaseIds?.has(skill.skillId)),
        }),
    skipped,
    // A plan built from an older notice may teach the subject without mapping its current topic names.
    subjectMapped:
      !extra &&
      !isWrittenTest &&
      mapped &&
      (ownSkills.length === 0 || namesAnyTopic(skillsByTopic, draft.topics)),
  };
}

/** Topic status requires evidence from mapped plan skills; otherwise display notice topics without claiming coverage. */
export function buildSyllabus(
  input: SyllabusInput,
): Omit<SyllabusView, "examDocument" | "goal" | "knownTopicsReturn" | "sharedExams"> {
  const { areaCourses, knownSkillIds, notice, sections = null, shared, skills } = input;

  const { items } = input;

  const ordinary = skills.filter((skill) => !skill.extra);
  const extraSkills = skills.filter((skill) => skill.extra);
  const extraIds = new Set(extraSkills.map((skill) => skill.skillId));
  const heldExtras = listHeldExtras({ extraIds, items });

  const areas = (extra: boolean) => [
    ...new Set([
      ...listAreas(extra ? skills.filter((skill) => heldExtras.has(skill.skillId)) : ordinary),
      ...items.flatMap((item) =>
        item.subject?.extra === extra && item.subject.area ? [item.subject.area] : [],
      ),
    ]),
  ];

  const extraAreas = areas(true);
  const { drafts: official, kind } = draftSubjects({ areas: areas(false), notice });

  const taughtAreas = new Set(listAreas(ordinary.filter((skill) => !skill.written)));
  const writtenAreas = new Set(listAreas(ordinary).filter((area) => !taughtAreas.has(area)));

  const writtenParts = matchWrittenParts({
    drafts: official,
    practice: input.writtenPractice,
    writtenAreas,
  });

  const itemArea = getItemAreas({ items, skills });
  const itemAreas = new Set(items.map((item) => itemArea(item)));

  const subjectsInScope = official.flatMap((draft, index) => {
    const writtenPart = writtenParts[index] ?? null;

    // The plan's own name for a written test with no question to practice: nothing is behind it.
    const isEmpty =
      draft.source === "plan" &&
      writtenPart === null &&
      draft.areas.every((area) => writtenAreas.has(area) && !itemAreas.has(area));

    return isEmpty ? [] : [{ ...draft, writtenPart }];
  });

  const { drafts: extraDrafts } = draftSubjects({ areas: extraAreas, notice: null });

  const drafts = [
    ...subjectsInScope,
    ...extraDrafts.map((draft) => ({ ...draft, writtenPart: null })),
  ];

  const displayWeights = getDisplayWeights(
    drafts.map(({ source, weight }) => ({ share: weight, source })),
  );

  const mapped = kind === "notice" && ordinary.some((skill) => skill.topics.length > 0);
  const skillsByTopic = indexTopicSkills(skills);
  const skillNames = new Map(skills.map((skill) => [skill.skillId, skill.name]));
  const next = items.find((item) => item.status === "todo");
  const nextKey = next ? chapterKeyOf(next) : null;
  const keys = toKeys(drafts.map((draft) => draft.name));

  const rows = listSubjectChapters({
    chapters: { chapterTitles: input.chapterTitles, nextKey, skillNames },
    subjects: drafts.map((draft, index) => {
      const extra = index >= subjectsInScope.length;

      const own = items.filter(
        (item) =>
          extra === (item.subject?.extra ?? extraIds.has(item.skillId ?? "")) &&
          draft.areas.includes(itemArea(item) ?? ""),
      );

      return { draft, extra, own };
    }),
  });

  const subjects = rows.map(({ chapters, draft, extra, linked, own }, index): SyllabusSubject => {
    const ownSkills = (extra ? extraSkills : ordinary).filter((skill) =>
      draft.areas.includes(skill.area),
    );

    const { notPlannedReason, skipped, subjectMapped } = readCoverage({
      draft,
      extra,
      input,
      mapped,
      own,
      ownSkills,
      skillsByTopic,
    });

    const topicSkills = { all: skillsByTopic, own: new Set(ownSkills) };
    const { test, wrote } = readWrittenTest(draft.writtenPart, input.writtenPractice);

    const built = withoutQuestions({ test, topics: draft.topics }).map((topic) => ({
      ...buildTopic({
        chapters: linked,
        items: { all: items, own },
        knownSkillIds,
        mapped: subjectMapped,
        pastBasicsSkillIds: input.pastBasicsSkillIds,
        skills: topicSkills,
        skipped,
        skippedBaseIds: input.skippedBaseIds,
        topic,
        wrote,
      }),
      frequency: draft.topicFrequency?.get(topic) ?? null,
      heading: draft.topicHeadings?.get(topic) ?? null,
    }));

    const topics = withHeadingStatuses(built);

    return {
      areas: draft.areas,
      chapters: chapters.map((chapter) => withoutKey(chapter)),
      covers:
        notPlannedReason && topics.length + chapters.length === 0
          ? ownSkills.map((skill) => skill.name)
          : [],
      displayWeight: displayWeights[index] ?? null,
      ...(extra && { extra: true }),
      group: draft.group,
      imageUrl: draft.areas.map((area) => areaCourses.get(area)?.imageUrl).find(Boolean) ?? null,
      key: keys[index] ?? draft.name,
      ...getSubjectProgress(own),
      ...measureSubject({
        areas: draft.areas,
        notPlannedReason,
        sections: extra ? null : sections,
      }),
      matrix: [...(draft.matrix ?? [])],
      name: draft.name,
      notPlannedReason,
      qualifyingParts: draft.qualifyingParts,
      questions: draft.questions,
      share: draft.share,
      sharedWith: extra ? [] : getSharedWith({ areas: draft.areas, shared }),
      shortName: getShortName({ areaCourses, draft }),
      source: draft.source,
      topicFrequencySource: draft.frequencySource ?? null,
      topics,
      topicsKnown: subjectMapped ? topics.filter((topic) => topic.status === "known").length : null,
      topicsStudied: subjectMapped
        ? topics.filter((topic) => topic.status === "studied").length
        : null,
      ...(draft.writtenPart && { writtenPart: draft.writtenPart }),
    };
  });

  const fromNotice = kind === "notice" ? notice : null;

  return {
    courseWeights: fromNotice?.courseWeights ?? null,
    fromMaterial: fromNotice?.fromMaterial ?? false,
    hasNotice: hasSyllabusNotice(notice),
    kind,
    lessons: sumPlannedLessons(items),
    noticeUrl: fromNotice?.url ?? null,
    passMarks: fromNotice?.passMarks ?? null,
    questionsSource: fromNotice?.questionsSource ?? null,
    subjectCount: subjectsInScope.filter(
      (subject) => kind !== "notice" || subject.source === "notice",
    ).length,
    subjects,
    topicCount: subjects.reduce((sum, subject) => sum + subject.topics.length, 0),
    topicsMapped: mapped,
    worthKnown: statesEveryWeight(subjectsInScope),
    writtenPractice: input.writtenPractice ?? null,
  };
}
