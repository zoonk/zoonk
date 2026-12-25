import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { findAreaSubject } from "../_utils/match-areas";
import { listAreaParts } from "./exam-parts";
import { type MockOption, getSubjectShares, isOptionArea } from "./mock-options";
import { type MockCandidate, type MockPlan, getMockDays, planMock } from "./mock-plan";
import { type MockEssayCandidate } from "./written-parts";
import { isQuestionSubject } from "./written-subject";
import { onlyObjectiveStructure, planWrittenTest } from "./written-test-plan";

export function toSubjectCandidates({
  candidates,
  structure,
}: {
  candidates: readonly MockCandidate[];
  structure: ExamStructure | null;
}): MockCandidate[] {
  const areas = new Set(candidates.map((candidate) => candidate.area));

  const matched = new Map(
    [...areas].map((area) => [area, area ? findAreaSubject({ area, structure }) : undefined]),
  );

  const asked = new Set(
    [...matched.values()].filter(
      (subject) => subject && structure && isQuestionSubject({ structure, subject }),
    ),
  );

  // Areas the notice doesn't name still fill a paper; a written or spoken paper's never do.
  if (asked.size === 0) {
    return candidates.filter((candidate) => !matched.get(candidate.area));
  }

  return candidates.flatMap((candidate) => {
    const subject = matched.get(candidate.area);
    return subject && asked.has(subject) ? [{ ...candidate, area: subject.name }] : [];
  });
}

function getSubjectSectionName(option: MockOption): string {
  return option.areas[0] ?? option.area ?? "";
}

function toSubjectStructure({
  option,
  structure,
}: {
  option: MockOption;
  structure: ExamStructure;
}): ExamStructure {
  const mock = structure.mock ?? {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" as const },
    sections: [],
    timeLimitMinutes: null,
    totalQuestions: null,
  };

  return {
    ...structure,
    mock: {
      ...mock,
      adaptive: false,
      sections: [
        {
          day: null,
          kind: "objective",
          minutes: option.minutes,
          name: getSubjectSectionName(option),
          questions: option.questions,
        },
      ],
      timeLimitMinutes: option.minutes,
      totalQuestions: option.questions,
    },
  };
}

export function planOptionMock({
  candidates,
  essays = [],
  listening,
  option,
  speaking,
  structure,
}: {
  candidates: readonly MockCandidate[];
  essays?: readonly MockEssayCandidate[];
  listening?: ReadonlyMap<string, readonly MockCandidate[]>;
  option: MockOption;
  speaking?: boolean;
  structure: ExamStructure | null;
}): MockPlan {
  if (option.kind === "written") {
    return planWrittenTest({ day: option.day, essays, structure });
  }

  if (option.kind === "area" && structure) {
    const section = getSubjectSectionName(option);
    const parts = option.areas.filter((name) => name !== section);

    const areaParts = [option.area, ...option.areas].flatMap((area) =>
      area ? listAreaParts({ area, structure }) : [],
    );

    // Areas are matched by their words, so each is matched once and not for every question.
    const seats = new Map(
      [...new Set(candidates.flatMap(({ area }) => area ?? []))]
        .filter((area) => isOptionArea({ area, option, structure }))
        .map((area) => {
          const subject = findAreaSubject({ area, structure })?.name;
          return [area, subject && parts.includes(subject) ? subject : section] as const;
        }),
    );

    const own = candidates.flatMap((candidate) => {
      const area = candidate.area === null ? undefined : seats.get(candidate.area);
      return area === undefined ? [] : [{ ...candidate, area }];
    });

    const subjectShares = getSubjectShares(structure).filter((share) =>
      option.areas.includes(share.name),
    );

    return planMock({
      adaptive: false,
      areaParts,
      candidates: own,
      fullLength: true,
      mockNumber: 0,
      structure: toSubjectStructure({ option, structure }),
      subjectShares: parts.length > 0 || subjectShares.length > 1 ? subjectShares : [],
    });
  }

  const objectiveOnly = option.kind === "objective";
  const planningStructure = objectiveOnly ? onlyObjectiveStructure(structure) : structure;
  const days = getMockDays(planningStructure);
  const fullLength = option.kind === "full" || objectiveOnly;

  const asked = fullLength ? candidates.filter((candidate) => !candidate.answered) : candidates;

  const bySubject = toSubjectCandidates({ candidates: asked, structure });

  return planMock({
    adaptive: planningStructure?.mock?.adaptive ?? false,
    candidates: bySubject,
    essays: objectiveOnly ? [] : essays,
    fullLength,
    listening: objectiveOnly ? undefined : listening,
    mockNumber: Math.max(0, days.indexOf(option.day)),
    speaking: !objectiveOnly && speaking,
    structure: planningStructure,
    subjectShares: getSubjectShares(structure),
  });
}
