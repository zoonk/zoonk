import { apportion } from "@zoonk/utils/apportion";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getObjectiveSectionNames, getSittingShares } from "./exam-parts";
import { getObjectiveSections } from "./mock-day-sections";
import { type MockFormat, getAreaFormat } from "./mock-format-mix";
import { type MockOption, findAreaSubject, getSubjectShares } from "./mock-options";
import {
  type MockCandidate,
  type MockPlan,
  countPlannedQuestions,
  getPlannedItemIds,
} from "./mock-plan";
import { type SubjectSkills, seatEveryFormat } from "./mock-seated-formats";

/** `isQuantitative` is false for a skill whose numeric questions came back empty. */
export type MockWritingSkill = { area: string | null; id: string; isQuantitative?: boolean | null };

export type MockFormatShortfall = {
  format: MockFormat;
  questionsPerSkill: number;
  skillIds: string[];
};

/**
 * Numbers go to a skill already answered in numbers, or, when the documents ask them in some parts
 * only, to the skills of those parts.
 */
function canWrite({
  candidates,
  format,
  skill,
}: {
  candidates: readonly MockCandidate[];
  format: MockFormat;
  skill?: MockWritingSkill;
}): boolean {
  const { writer } = format;

  if (writer.kind !== "item" || writer.answerFormat.format !== "numeric") {
    return true;
  }

  if (format.sections.length > 0) {
    return skill?.isQuantitative !== false;
  }

  if (skill?.isQuantitative === false) {
    return false;
  }

  const numeric = candidates.filter((candidate) => candidate.format?.startsWith("numeric:"));

  return (
    !skill ||
    skill.isQuantitative === true ||
    numeric.length === 0 ||
    numeric.some((candidate) => candidate.skillId === skill.id)
  );
}

type FormatCount = { format: MockFormat; needed: number; planned: number; wanted: number };

/** A format no section of this mock asks (the notice asks it on another day) needs no questions. */
function listAskedFormats({ mix, plan }: { mix: readonly MockFormat[]; plan: MockPlan }) {
  const wanted = plan.formatsWanted;
  return wanted ? mix.filter((format) => format.key in wanted) : [...mix];
}

function countFormats({
  candidates,
  mix,
  option,
  plan,
}: {
  candidates: readonly MockCandidate[];
  mix: readonly MockFormat[];
  option: { questions: number };
  plan: MockPlan;
}): FormatCount[] {
  const asked = listAskedFormats({ mix, plan });
  const weights = asked.map((format) => format.share);
  const needed = apportion({ total: option.questions, weights });
  const planned = new Set(getPlannedItemIds(plan));

  const fresh = candidates.filter(
    (candidate) => !candidate.answered && planned.has(candidate.itemId),
  );

  return asked.map((format, index) => ({
    format,
    needed: needed[index] ?? 0,
    planned: fresh.filter((candidate) => asked.length === 1 || candidate.format === format.key)
      .length,
    wanted: plan.formatsWanted?.[format.key] ?? 0,
  }));
}

function listShortFormats(input: {
  candidates: readonly MockCandidate[];
  mix: readonly MockFormat[];
  option: { questions: number };
  plan: MockPlan;
}): MockFormat[] {
  const { candidates, mix, option, plan } = input;
  const newQuestions = countPlannedQuestions(plan) - plan.reused;
  const asked = listAskedFormats({ mix, plan });
  const writable = asked.filter((format) => canWrite({ candidates, format }));
  const fallback = newQuestions < option.questions ? writable[0] : undefined;

  return countFormats(input)
    .filter(
      ({ format, planned, wanted }) => (wanted > 0 && planned < wanted) || format === fallback,
    )
    .map(({ format }) => format)
    .filter((format) => writable.includes(format));
}

/** How many of a format's questions each subject's skills write: each subject's share of the format. */
function getSubjectQuotas({
  option,
  plan,
  size,
  structure,
  subjects,
}: {
  option: Pick<MockOption, "questions"> & Partial<Pick<MockOption, "kind">>;
  plan: MockPlan;
  size: number;
  structure: ExamStructure | null;
  subjects: readonly SubjectSkills[];
}): Map<string, number> {
  const shares = getSittingShares({
    allSections: option.kind === "area" ? [] : getObjectiveSectionNames(structure),
    asked: getObjectiveSections(structure)
      .filter(({ day }) => day === plan.day)
      .map(({ name }) => name),
    shares: getSubjectShares(structure),
  });

  const bySubject = Map.groupBy(shares, ({ name }) => name);

  const counts = apportion({
    total: size,
    weights: subjects.map(({ name, skillIds }) => {
      const questions = bySubject
        .get(name)
        ?.reduce((sum, share) => sum + (share.questions ?? 0), 0);

      return questions && questions > 0 ? questions : skillIds.length;
    }),
  });

  return new Map(subjects.map(({ name }, index) => [name, counts[index] ?? 0]));
}

export function getMockQuestionsShortfall({
  candidates,
  mix,
  option,
  plan,
  skills,
  onlyMissing = false,
  structure,
}: {
  candidates: readonly MockCandidate[];
  mix: readonly MockFormat[];
  option: Pick<MockOption, "questions"> & Partial<Pick<MockOption, "kind">>;
  plan: MockPlan;
  skills: readonly MockWritingSkill[];
  onlyMissing?: boolean;
  structure: ExamStructure | null;
}): MockFormatShortfall[] {
  const shortFormats = new Set(listShortFormats({ candidates, mix, option, plan }));

  if (shortFormats.size === 0) {
    return [];
  }

  const selected = new Set(getPlannedItemIds(plan));

  const fresh = candidates.filter(
    (candidate) => !candidate.answered && selected.has(candidate.itemId),
  );

  const demand = plan.formatsWanted
    ? Object.values(plan.formatsWanted).reduce((sum, count) => sum + count, 0)
    : option.questions;

  let remaining = onlyMissing ? Math.max(0, demand - fresh.length) : Number.POSITIVE_INFINITY;

  const areas = [...new Set(skills.map((skill) => skill.area))];

  const names = new Map(
    areas.map((area) => [area, area ? (findAreaSubject({ area, structure })?.name ?? area) : ""]),
  );

  const subjectOf = (skill: MockWritingSkill) => names.get(skill.area) ?? "";

  const subjects = [...Map.groupBy(skills, subjectOf)].map(([name, group]) => ({
    name,
    skillIds: group.map((skill) => skill.id),
  }));

  const writersFor = (format: MockFormat) => {
    const formats = new Map(
      areas.map((area) => [area, getAreaFormat({ area, format, structure })]),
    );

    const eligible = skills.flatMap((skill) => {
      const own = formats.get(skill.area);
      return own && canWrite({ candidates, format: own, skill }) ? [{ format: own, skill }] : [];
    });

    return Map.groupBy(eligible, ({ skill }) => subjectOf(skill));
  };

  const writers = new Map(mix.map((format) => [format, writersFor(format)]));

  // An area mock and skills outside any subject have no paper to seat, so they split by shares.
  const seated =
    option.kind === "area" || subjects.some(({ name }) => !name)
      ? null
      : seatEveryFormat({
          canSeat: (name, format) => writers.get(format)?.has(name) ?? false,
          mix,
          plan,
          size: demand,
          structure,
          subjects,
        });

  return countFormats({ candidates, mix, option, plan }).flatMap(({ format, needed, wanted }) => {
    const bySubject = writers.get(format);
    const size = plan.formatsWanted ? wanted : needed;

    if (!shortFormats.has(format) || !bySubject?.size || size === 0) {
      return [];
    }

    const eligibleSubjects = [...bySubject.entries()];

    const quotas =
      seated?.get(format.key) ??
      getSubjectQuotas({
        option,
        plan,
        size,
        structure,
        subjects: eligibleSubjects.map(([name, group]) => ({
          name,
          skillIds: group.map(({ skill }) => skill.id),
        })),
      });

    const writes = eligibleSubjects.flatMap(([name, group]) => {
      const quota = quotas.get(name) ?? 0;

      const held = group.map(
        ({ skill }) =>
          fresh.filter(
            (candidate) =>
              candidate.skillId === skill.id &&
              (mix.length === 1 || candidate.format === format.key),
          ).length,
      );

      const missing = Math.min(
        remaining,
        Math.max(0, quota - held.reduce((sum, count) => sum + count, 0)),
      );

      remaining -= missing;

      if (!missing) {
        return [];
      }

      const ordered = group
        .map((entry, i) => ({ ...entry, held: held[i] ?? 0 }))
        .toSorted((first, second) => first.held - second.held);

      const counts = apportion({ total: missing, weights: ordered.map(() => 1) });

      return ordered.flatMap(({ format: own, skill }, i) => {
        const questionsPerSkill = counts[i] ?? 0;

        return questionsPerSkill ? [{ format: own, questionsPerSkill, skillId: skill.id }] : [];
      });
    });

    const groups = Map.groupBy(writes, (write) =>
      JSON.stringify([write.format.style, write.questionsPerSkill]),
    );

    return [...groups.values()].flatMap((group) =>
      group[0]
        ? [
            {
              format: group[0].format,
              questionsPerSkill: group[0].questionsPerSkill,
              skillIds: group.map((write) => write.skillId),
            },
          ]
        : [],
    );
  });
}
