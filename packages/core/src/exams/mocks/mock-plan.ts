import { type ItemFormat } from "@zoonk/db";
import { type ExamStructure, type SectionNavigation } from "../../library/exams/blueprint-contract";
import { getSittingShares, listSectionParts } from "./exam-parts";
import { fitToClock } from "./mock-clock-fit";
import {
  getDaySections,
  getObjectiveSections,
  sectionMinutes,
  sectionQuotas,
  toSectionRules,
} from "./mock-day-sections";
import { getFormatQuotas, getSectionMix } from "./mock-format-mix";
import { planListeningSection, planSpeakingSection } from "./mock-oral-sections";
import { countReused } from "./mock-reuse";
import { type MockRouting, isNextModule, toRouting } from "./mock-routing";
import { mapAreasToSections } from "./mock-section-areas";
import {
  getSectionName,
  orderBySubjectShares,
  recordSeatedParts,
  sectionPool,
} from "./mock-section-pool";
import { takeQuestions } from "./mock-sets";
import { type SubjectShare, splitPartShares } from "./mock-subject-shares";
import {
  type MockDayWrittenPart,
  type MockEssayCandidate,
  withWrittenParts,
} from "./written-parts";

const WEEKLY_MOCK_SHARE = 0.5;

const DEFAULT_MINUTES_PER_QUESTION = 3;

export type MockCandidate = {
  answered: boolean;
  lastMockUse?: number;
  area: string | null;
  difficulty: number | null;
  format?: string | null;
  itemFormat: ItemFormat;
  itemId: string;
  set?: { id: string; position: number; size: number };
  skillId: string;
};

export type MockSectionPlan = {
  breakAfterMinutes?: number | null;
  essays: string[];
  itemIds: string[];
  kind?: "listening" | "speaking";
  minutes: number;
  name: string | null;
  questions: number;
  routing: MockRouting | null;
  navigation?: SectionNavigation | null;
  tools?: string | null;
};

export type MockPlan = {
  day: number | null;
  formatsWanted?: Record<string, number>;
  fullLength: boolean;
  itemParts?: Record<string, string>;
  minutes: number;
  reused: number;
  sections: MockSectionPlan[];
  written: MockDayWrittenPart[];
};

function asksAnything(section: MockSectionPlan): boolean {
  return section.questions > 0 || section.essays.length > 0 || section.kind === "speaking";
}

export function getMockDays(structure: ExamStructure | null): (number | null)[] {
  const days = [...new Set((structure?.mock?.sections ?? []).map((section) => section.day))];
  return days.length > 0 ? days : [null];
}

export function getPace(structure: ExamStructure | null): number {
  const mock = structure?.mock;

  if (mock?.timeLimitMinutes && mock.totalQuestions) {
    return mock.timeLimitMinutes / mock.totalQuestions;
  }

  return DEFAULT_MINUTES_PER_QUESTION;
}

export function planMock({
  adaptive,
  candidates,
  scheduledOutline,
  essays = [],
  fullLength,
  listening = new Map(),
  areaParts,
  mockNumber,
  speaking = false,
  structure,
  subjectShares = [],
}: {
  adaptive: boolean;
  candidates: readonly MockCandidate[];
  scheduledOutline?: MockPlan;
  essays?: readonly MockEssayCandidate[];
  fullLength: boolean;
  listening?: ReadonlyMap<string, readonly MockCandidate[]>;
  mockNumber: number;
  areaParts?: readonly string[];
  speaking?: boolean;
  structure: ExamStructure | null;
  subjectShares?: readonly SubjectShare[];
}): MockPlan {
  const days = getMockDays(structure);
  const day = days[mockNumber % days.length] ?? null;

  const sections = getDaySections({
    day,
    listening: new Set(listening.keys()),
    speaking: speaking && fullLength,
    structure,
  });

  const pace = getPace(structure);
  const share = fullLength ? 1 : WEEKLY_MOCK_SHARE;
  const objective = getObjectiveSections(structure);
  const allSections = objective.length > 0 ? objective : sections;
  const shares = splitPartShares({ candidates, shares: subjectShares });

  const sectionNames = allSections.flatMap(({ name }) => name ?? []);
  const areaSections = mapAreasToSections({ allSections, candidates, structure });

  const byArea = areaSections !== null;

  const quotasBySection = sectionQuotas(sections, share);

  const formatsWanted: Record<string, number> = {};
  const planned: MockSectionPlan[] = [];
  const itemParts = new Map<string, string>();
  const used = new Set([...listening.values()].flat().map((candidate) => candidate.itemId));

  sections.forEach((section, index) => {
    const wanted = quotasBySection[index] ?? 0;
    const recordings = section.kind === "listening" ? listening.get(section.name ?? "") : null;

    if (recordings) {
      planned.push(planListeningSection({ pace, pool: recordings, section, wanted }));
      return;
    }

    if (section.kind === "speaking") {
      planned.push(planSpeakingSection(section));
      return;
    }

    const previous = sections[index - 1]?.name ?? null;
    const routed = adaptive && isNextModule({ current: section.name, previous });
    const sectionParts = areaParts ?? listSectionParts({ section: section.name, structure });
    const sectionMix = getSectionMix({ parts: sectionParts, structure });
    const asked = new Set(sectionMix.map((format) => format.key));

    const placement = orderBySubjectShares({
      eligible: areaParts
        ? new Set(shares)
        : getSittingShares({ allSections: sectionNames, asked: [section.name], shares }),
      pool: sectionPool({ areaSections, candidates, section }).filter(
        (candidate) =>
          !used.has(candidate.itemId) && (!candidate.format || asked.has(candidate.format)),
      ),
      portion: routed ? share * 2 : share,
      subjectShares: shares,
      wanted: routed ? wanted * 2 : wanted,
    });

    const { pool } = placement;
    const routing = routed ? toRouting({ pool, wanted }) : null;
    const quotas = getFormatQuotas({ mix: sectionMix, wanted: routed ? wanted * 2 : wanted });
    const picked = routing ? [] : takeQuestions({ pool, quotas, wanted });
    const reserved = routing ? [...routing.easier, ...routing.harder] : picked;

    const questions = routing
      ? Math.min(wanted, routing.easier.length, routing.harder.length)
      : picked.length;

    planned.push({
      ...toSectionRules(section),
      essays: [],
      itemIds: picked,
      minutes: sectionMinutes({ pace, picked: questions, section }),
      name: getSectionName({ allSections, byArea, section }),
      questions,
      routing,
    });

    for (const [key, count] of quotas) {
      formatsWanted[key] = (formatsWanted[key] ?? 0) + count;
    }

    reserved.forEach((itemId) => used.add(itemId));
    recordSeatedParts({ assignments: placement.itemParts, itemParts, reserved });
  });

  const written = withWrittenParts({ day, essays, fullLength, sections: planned, structure });

  const asked = written.sections.filter((plan) => asksAnything(plan));
  const count = asked.reduce((sum, section) => sum + section.questions, 0);

  const clock =
    scheduledOutline && count === countPlannedQuestions(scheduledOutline)
      ? scheduledOutline.minutes
      : undefined;

  const plans = fitToClock({ clock, sections: asked });

  return {
    day,
    formatsWanted,
    fullLength,
    ...(itemParts.size > 0 && { itemParts: Object.fromEntries(itemParts) }),
    minutes: clock ?? plans.reduce((sum, plan) => sum + plan.minutes, 0),
    reused: countReused({ candidates, sections: plans }),
    sections: plans,
    written: written.written,
  };
}

export function outlineMock({
  clock,
  day: requestedDay,
  essays = [],
  fullLength,
  listening,
  speaking = false,
  structure,
}: {
  clock?: number;
  day?: number | null;
  essays?: readonly MockEssayCandidate[];
  fullLength: boolean;
  listening?: ReadonlySet<string>;
  speaking?: boolean;
  structure: ExamStructure | null;
}): MockPlan {
  const day = requestedDay === undefined ? (getMockDays(structure)[0] ?? null) : requestedDay;
  const pace = getPace(structure);
  const share = fullLength ? 1 : WEEKLY_MOCK_SHARE;

  const daySections = getDaySections({
    day,
    listening,
    speaking: speaking && fullLength,
    structure,
  });

  const quotasBySection = sectionQuotas(daySections, share);

  const asked = daySections.map((section, index): MockSectionPlan => {
    if (section.kind === "speaking") {
      return planSpeakingSection(section);
    }

    const questions = quotasBySection[index] ?? 0;

    return {
      ...toSectionRules(section),
      essays: [],
      itemIds: [],
      ...(section.kind === "listening" && { kind: "listening" as const }),
      minutes: sectionMinutes({ pace, picked: questions, section }),
      name: section.name,
      questions,
      routing: null,
    };
  });

  const result = withWrittenParts({ day, essays, fullLength, sections: asked, structure });

  const sections = fitToClock({ clock, sections: result.sections });

  return {
    day,
    fullLength,
    minutes: clock ?? sections.reduce((sum, section) => sum + section.minutes, 0),
    reused: 0,
    sections,
    written: result.written,
  };
}

export function getMockClock({
  day,
  fullLength,
  structure,
}: {
  day: number | null;
  fullLength: boolean;
  structure: ExamStructure | null;
}): number {
  const listening = new Set(
    (structure?.mock?.sections ?? []).flatMap((section) =>
      section.day === day && section.kind === "listening" ? [section.name] : [],
    ),
  );

  const outline = outlineMock({ day, fullLength, listening, structure });

  return outline.written
    .filter((part) => !part.asked)
    .reduce((sum, part) => sum + (part.minutes ?? 0), outline.minutes);
}

export function listMockClocks(
  structure: ExamStructure | null,
): { day: number | null; fullMinutes: number; minutes: number }[] {
  return getMockDays(structure).map((day) => ({
    day,
    fullMinutes: getMockClock({ day, fullLength: true, structure }),
    minutes: getMockClock({ day, fullLength: false, structure }),
  }));
}

/** Read from the first day with something to ask at this length. */
export function getWeeklyMockMinutes({
  fullLength,
  structure,
}: {
  fullLength: boolean;
  structure: ExamStructure | null;
}): number {
  const minutes = listMockClocks(structure).map((clock) =>
    fullLength ? clock.fullMinutes : clock.minutes,
  );

  return minutes.find((clock) => clock > 0) ?? 0;
}

/** Includes both alternatives of routed modules; use `countPlannedQuestions` for the number actually answered. */
export function getPlannedItemIds(plan: MockPlan): string[] {
  const ids = plan.sections.flatMap((section) =>
    section.routing ? [...section.routing.easier, ...section.routing.harder] : section.itemIds,
  );

  return [...new Set(ids)];
}

export function countPlannedQuestions(plan: MockPlan): number {
  return plan.sections.reduce((sum, section) => sum + section.questions, 0);
}
