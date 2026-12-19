import { normalizeString } from "@zoonk/utils/string";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type ExamStructure } from "../exams/blueprint-contract";

type NoticeSkill = {
  area: string | null;
  id: string;
  outcome?: boolean;
  prerequisites?: readonly string[];
  topics?: readonly string[];
};

type NoticeSubject = {
  choiceGroup?: string | null;
  name: string;
  onlyFor?: readonly string[];
  questions?: number | null;
  shortName?: string | null;
  topics: readonly string[];
  weight?: number | null;
};

/**
 * A subject is asked even when the notice lists no syllabus for it when the notice scores it, such as
 * a language paper, or when it's an option, which the learners who pick it sit.
 */
export function isAskedSubject({
  choiceGroup,
  onlyFor,
  questions,
  weight,
}: Pick<NoticeSubject, "choiceGroup" | "onlyFor" | "questions" | "weight">) {
  return (
    (questions ?? 0) > 0 || (weight ?? 0) > 0 || Boolean(choiceGroup) || Boolean(onlyFor?.length)
  );
}

export function noticeSubjects(structure: ExamStructure | null): readonly NoticeSubject[] {
  return (
    structure?.subjects.map(
      ({ choiceGroup, name, onlyFor, questions, shortName, topics, weight }) => ({
        choiceGroup,
        name,
        onlyFor,
        questions,
        shortName: shortName ?? null,
        topics,
        weight,
      }),
    ) ?? []
  );
}

export function findOutsideNoticeSkills({
  protectedIds = new Set<string>(),
  skills,
  subjects,
}: {
  protectedIds?: ReadonlySet<string>;
  skills: readonly NoticeSkill[];
  subjects: readonly NoticeSubject[];
}): string[] {
  const noticeTopics = new Set(subjects.flatMap((subject) => subject.topics.map(normalizeString)));

  const teachesNotice = (skill: NoticeSkill) =>
    skill.topics?.some((topic) => noticeTopics.has(normalizeString(topic))) === true;

  const official = skills.filter((skill) => teachesNotice(skill));

  if (official.length === 0) {
    return [];
  }

  const areas = [...new Set(skills.flatMap((skill) => skill.area || []))];
  const named = matchAreasToSubjects({ areas, subjects });

  const isNoticeContent = (skill: NoticeSkill) => {
    const subject = skill.area === null ? undefined : subjects[named.get(skill.area) ?? -1];

    return (
      subject !== undefined &&
      (skill.topics?.length !== 0 || (subject.topics.length === 0 && isAskedSubject(subject)))
    );
  };

  const roots = skills.filter(
    (skill) => teachesNotice(skill) || (!protectedIds.has(skill.id) && isNoticeContent(skill)),
  );

  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  const kept = new Set<string>();

  function visit(id: string) {
    if (!kept.has(id)) {
      kept.add(id);
      byId.get(id)?.prerequisites?.forEach(visit);
    }
  }

  roots.forEach((skill) => visit(skill.id));

  return skills.flatMap((skill) =>
    kept.has(skill.id) || skill.outcome || protectedIds.has(skill.id) ? [] : [skill.id],
  );
}
