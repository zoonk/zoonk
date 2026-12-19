import {
  type ExamOutline,
  findUncoveredTopics,
  formatExamOutline,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import {
  type SkillGraphParams,
  type SkillsPart,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import {
  normalizeNoticeSections,
  sizeNoticeRounds,
} from "@zoonk/ai/tasks/curriculum/skill-graph-generation";
import { normalizeString } from "@zoonk/utils/string";
import { matchNoticeAreas } from "../../exams/_utils/match-areas";
import { applyGraphCoverage } from "./add-coverage-skills";
import { type PlannedSkillGraph } from "./goal-plan-graph";

type Frame = SkillsPart["frame"];
type WrittenSection = Parameters<typeof normalizeNoticeSections>[0]["written"][number];

const MAX_NEW_NOTICE_COURSES = 6;

/** A subject the notice scores needs skills even when it lists no syllabus, such as a language paper. */
function isAsked(subject: ExamOutline["subjects"][number]): boolean {
  return (
    subject.topics.length > 0 ||
    Boolean(subject.writtenTasks?.length) ||
    (subject.questions ?? 0) > 0 ||
    (subject.weight ?? 0) > 0
  );
}

export function listMissingNoticeSubjects({
  graph,
  outline,
}: {
  graph: { skills: readonly { area: string }[] };
  outline: ExamOutline;
}): string[] {
  const areas = [...new Set(graph.skills.map((skill) => skill.area))];
  const { matches } = matchNoticeAreas({ areas, subjects: outline.subjects });
  const taught = new Set(matches.values());

  return outline.subjects.flatMap((subject, index) =>
    !taught.has(index) && isAsked(subject) ? [`S${index + 1}`] : [],
  );
}

export function placeNoticeSkills({
  coverage,
  graph,
  outline,
}: {
  coverage: Parameters<typeof applyGraphCoverage>[0]["coverage"];
  graph: PlannedSkillGraph;
  outline: ExamOutline;
}) {
  const placed = applyGraphCoverage({
    coverage: { ...coverage, missing: [] },
    graph,
    outline: {
      ...outline,
      subjects: outline.subjects.map((subject) => ({ ...subject, topics: [] })),
    },
  });

  const missingSubjects = listMissingNoticeSubjects({ graph: placed.graph, outline });

  if (missingSubjects.length === 0) {
    return {
      ...applyGraphCoverage({ coverage, graph, outline }),
      missingSubjects,
      needsCoverage: false,
    };
  }

  return {
    ...placed,
    missingSubjects,
    needsCoverage: coverage.missing.some(
      (skill) =>
        !missingSubjects.some(
          (id) => skill.area === outline.subjects[Number(id.slice(1)) - 1]?.name,
        ),
    ),
  };
}

export function buildNoticeFramePrompt({
  graph,
  outline,
  params,
}: {
  graph: PlannedSkillGraph;
  outline: ExamOutline;
  params: SkillGraphParams;
}): SkillGraphParams {
  const courses = graph.courses.map(({ title }) => title).join(", ");

  return {
    ...params,
    context: [
      params.context,
      `Existing courses: ${courses}. Keep these where they teach the subject. Add courses for disciplines they do not teach.`,
    ]
      .filter(Boolean)
      .join("\n"),
    examBlueprint: outline,
  };
}

export function extendNoticeFrame({
  draft,
  graph,
  subjects,
}: {
  draft: Frame;
  graph: PlannedSkillGraph;
  subjects: readonly string[];
}): Frame {
  const roundCount =
    graph.skills.length > 0
      ? Math.max(...graph.skills.map((skill) => skill.phase))
      : draft.phases.length;

  const phases = Array.from({ length: roundCount }, (_, index) => {
    const saved = graph.phases[index];
    return saved?.title ? saved : (draft.phases[index] ?? { milestone: "", title: "" });
  });

  const courses = [...graph.courses];
  const keys = new Map<string, string>();

  for (const course of draft.courses) {
    const existing = courses.find(
      (item) =>
        item.countrySpecific === course.countrySpecific &&
        Boolean(item.practitioner) === Boolean(course.practitioner) &&
        normalizeString(item.title) === normalizeString(course.title),
    );

    const key = existing?.key ?? nextCourseKey(courses);
    keys.set(course.key.trim().toLowerCase(), key);

    if (!existing) {
      courses.push({ ...course, key });
    }
  }

  const sections = draft.sections.map((section) => ({
    ...section,
    course: keys.get(section.course.trim().toLowerCase()) ?? courses[0]?.key ?? "",
    phases: [
      ...new Set(
        section.phases.map((phase) => Math.max(1, Math.min(roundCount, Math.round(phase)))),
      ),
    ],
  }));

  if (
    roundCount === 0 ||
    subjects.some((id) => !sections.some((section) => section.subject === id))
  ) {
    throw new Error("The graph frame must include every missing notice subject.");
  }

  const missing = sections.filter((section) => subjects.includes(section.subject));
  const existing = new Set(graph.courses.map((course) => course.key));
  const requested = new Set(missing.map((section) => section.course));

  const admitted = new Set([
    ...existing,
    ...[...requested].filter((key) => !existing.has(key)).slice(0, MAX_NEW_NOTICE_COURSES),
  ]);

  return {
    courses: courses.filter((course) => admitted.has(course.key)),
    phases,
    sections: missing.filter((section) => admitted.has(section.course)),
  };
}

function nextCourseKey(courses: readonly { key: string }[]): string {
  return (
    Array.from({ length: courses.length + 1 }, (_, index) => `notice-course-${index + 1}`).find(
      (key) => !courses.some((course) => course.key === key),
    ) ?? ""
  );
}

export function requireNoticeSection({ output, provenance }: WrittenSection): WrittenSection {
  if (output.skills.length === 0) {
    throw new Error("No skills were written for the notice sections.");
  }

  return { output, provenance };
}

export function addNoticeSections({
  frame,
  graph,
  needsCoverage,
  outline,
  written,
}: {
  frame: Frame;
  graph: PlannedSkillGraph;
  needsCoverage: boolean;
  outline: ExamOutline;
  written: WrittenSection[];
}) {
  const areas = new Set(frame.sections.map((section) => section.area));

  const additions = normalizeNoticeSections({
    frame,
    outline,
    skills: graph.skills,
    written,
  }).filter(({ skill }) => areas.has(skill.area));

  const skills = additions.map(({ skill }) => skill);

  if ([...areas].some((area) => !skills.some((skill) => skill.area === area))) {
    throw new Error("The graph writer must teach every requested notice section.");
  }

  const used = new Set(skills.map((skill) => skill.course));
  const existing = new Set(graph.courses.map((course) => course.key));
  const existingSkills = new Set(graph.skills.map((skill) => skill.key));

  const provenanceByKey = Object.fromEntries(
    additions.flatMap(({ provenance, skill }) =>
      provenance && !existingSkills.has(skill.key) ? [[skill.key, provenance]] : [],
    ),
  );

  const combined = [...graph.skills, ...skills];

  const { estimatedHours, phases } = sizeNoticeRounds({
    roundCount: frame.phases.length,
    skills: combined,
  });

  const extended = {
    ...graph,
    courses: [
      ...graph.courses,
      ...frame.courses.filter((course) => !existing.has(course.key) && used.has(course.key)),
    ],
    estimatedHours,
    phases: phases.map((round, index) => {
      const saved = graph.phases[index];
      return saved?.title ? saved : round;
    }),
    skills: combined,
  };

  return {
    graph: extended,
    needsCoverage:
      needsCoverage || findUncoveredTopics({ outline, skills: extended.skills }).length > 0,
    provenanceByKey,
  };
}

export function toNoticeReferences(outline: ExamOutline) {
  return [{ text: formatExamOutline(outline), title: outline.name }];
}
