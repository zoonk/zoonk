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
  name: string;
  questions?: number | null;
  shortName?: string | null;
  topics: readonly string[];
  weight?: number | null;
};

/** A subject the notice scores is asked even when it lists no syllabus, such as a language paper. */
export function isScoredSubject({
  questions,
  weight,
}: Pick<NoticeSubject, "questions" | "weight">) {
  return (questions ?? 0) > 0 || (weight ?? 0) > 0;
}

export function noticeSubjects(structure: ExamStructure | null): readonly NoticeSubject[] {
  return (
    structure?.subjects.map(({ name, questions, shortName, topics, weight }) => ({
      name,
      questions,
      shortName: shortName ?? null,
      topics,
      weight,
    })) ?? []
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
      (skill.topics?.length !== 0 || (subject.topics.length === 0 && isScoredSubject(subject)))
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
