import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getLanguageCountry, isCountryCode } from "@zoonk/utils/countries";
import {
  getTaughtRegion,
  getVarietyFlagCode,
  isLanguageRegion,
} from "@zoonk/utils/language-regions";
import { searchCourses } from "../../courses/search-courses";
import { type Allowance } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { getLessonVariety } from "../../goals/_utils/content-country-view";
import { hasCountryReading, isCountryGoal } from "../../goals/_utils/goal-content-country";
import { MAX_GOAL_PROMPT_LENGTH } from "../../goals/goal-input-limits";
import { loadDuePronunciation } from "../../language/pronunciation/load-due-pronunciation";
import { loadGoalMistakeSkillIds } from "../../learner/_utils/goal-skill-graph";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { buildSyllabus } from "../../view-models/syllabus/_utils/build-syllabus";
import { loadSyllabusInput } from "../../view-models/syllabus/_utils/load-syllabus";
import { type TutorToolOffer } from "../tutor-tool-offer-contract";
import { type TutorToolResult } from "./tutor-tool-result";

type StartGoalOffer = Extract<TutorToolOffer, { kind: "startGoal" }>;

/** Plus offers cannot unlock its own daily cap; leave that refusal to goal creation. */
function getStartGoalAccess(allowance: Allowance | null): StartGoalOffer["access"] {
  if (!allowance || allowance.tier === "plus") {
    return "open";
  }

  const { limit, used } = allowance.activeGoals;
  const newGoalsLeft = allowance.items.find((item) => item.kind === "goal")?.remaining;
  const atGoalLimit = limit !== null && used >= limit;

  return atGoalLimit || newGoalsLeft === 0 ? "plusRequired" : "open";
}

async function findCatalogCourse({
  language,
  topic,
}: {
  language: string;
  topic: string | null;
}): Promise<Extract<TutorToolOffer, { kind: "startGoal" }>["course"]> {
  const [course] = topic
    ? await searchCourses({ filterByLanguage: true, language, limit: 1, query: topic })
    : [];

  if (!course) {
    return null;
  }

  return {
    brandSlug: course.organization.slug,
    description: course.description,
    id: course.id,
    imageUrl: course.imageUrl,
    slug: course.slug,
    title: course.title,
  };
}

/** `words` null takes the learner's whole message (`asked`), every detail of it kept. */
export async function offerStartGoal({
  asked,
  goal,
  topic,
  words,
}: {
  asked: string;
  goal: Goal;
  topic: string | null;
  words: string | null;
}): Promise<TutorToolResult> {
  const filled = (words?.trim() || asked.trim()).slice(0, MAX_GOAL_PROMPT_LENGTH);
  const title = topic?.trim() || null;

  const [allowance, course] = await Promise.all([
    getAllowance(),
    findCatalogCourse({ language: goal.language, topic: title }),
  ]);

  return {
    offer: {
      access: getStartGoalAccess(allowance),
      course,
      goal: filled,
      kind: "startGoal",
      topic: title,
    },
    status: "offered",
  };
}

export async function offerEssay(goal: Goal): Promise<TutorToolResult> {
  const input = goal.kind === "exam" ? await loadSyllabusInput(goal) : null;
  const practice = input?.writtenPractice;

  const subject =
    input && practice
      ? buildSyllabus(input).subjects.find((candidate) =>
          candidate.areas.some((area) => practice.parts.includes(area)),
        )
      : null;

  if (!practice || !subject) {
    return { reason: goal.kind === "exam" ? "notWritten" : "notExam", status: "unavailable" };
  }

  return {
    offer: {
      access: "open",
      cadence: practice.cadence,
      goalId: goal.id,
      kind: "essay",
      subject: subject.name,
      subjectKey: subject.key,
    },
    status: "offered",
  };
}

export async function offerMistakes(goal: Goal): Promise<TutorToolResult> {
  const skillIds = await loadGoalMistakeSkillIds(goal.id);

  const open = await prisma.mistake.count({
    where: { ...openVisibleMistakeWhere, skillId: { in: skillIds }, userId: goal.userId },
  });

  return open > 0
    ? { offer: { goalId: goal.id, kind: "mistakes", open }, status: "offered" }
    : { reason: "noMistakes", status: "unavailable" };
}

export async function offerPronunciation(goal: Goal): Promise<TutorToolResult> {
  if (goal.kind !== "language" || !goal.targetLanguage) {
    return { reason: "notLanguage", status: "unavailable" };
  }

  const due = await loadDuePronunciation({
    language: goal.targetLanguage,
    now: new Date(),
    userId: goal.userId,
  });

  return due
    ? { offer: { ...due, goalId: goal.id, kind: "pronunciation" }, status: "offered" }
    : { reason: "nothingDue", status: "unavailable" };
}

export function offerVariety({
  country,
  goal,
}: {
  country: string | null;
  goal: Goal;
}): TutorToolResult {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return { reason: "notLanguage", status: "unavailable" };
  }

  const region = country?.trim().toUpperCase() ?? "";
  const taughtRegion = getTaughtRegion(targetLanguage);

  if (!taughtRegion || !isLanguageRegion({ language: targetLanguage, region })) {
    return { reason: "countryNotOffered", status: "unavailable" };
  }

  if (region === goal.targetRegion) {
    return { reason: "alreadySet", status: "unavailable" };
  }

  return {
    offer: {
      goalId: goal.id,
      kind: "variety",
      languageFlag: getVarietyFlagCode({ language: targetLanguage, region }),
      targetLanguage,
      targetRegion: region,
      taughtRegion,
    },
    status: "offered",
  };
}

export async function offerPlus(): Promise<TutorToolResult> {
  const allowance = await getAllowance();

  return { offer: { kind: "plus", subscribed: allowance?.tier === "plus" }, status: "offered" };
}

export async function offerCountry({
  country,
  goal,
  kind,
}: {
  country: string | null;
  goal: Goal;
  kind: "contentCountry" | "homeCountry";
}): Promise<TutorToolResult> {
  const code = country?.trim().toUpperCase() ?? "";

  if (!isCountryCode(code)) {
    return { reason: "countryNotOffered", status: "unavailable" };
  }

  if (kind === "contentCountry" && !isCountryGoal(goal)) {
    return { reason: "notCountryGoal", status: "unavailable" };
  }

  const profile =
    kind === "homeCountry"
      ? await prisma.userLearningProfile.findUnique({ where: { userId: goal.userId } })
      : null;

  const ownCountry = getLanguageCountry(goal.language);

  const current =
    kind === "homeCountry" ? profile?.homeCountry : (goal.contentCountry ?? ownCountry);

  if (code === current && (kind === "homeCountry" || hasCountryReading(goal))) {
    return { reason: "alreadySet", status: "unavailable" };
  }

  return {
    offer: {
      country: code,
      countryName: new Intl.DisplayNames([goal.language], { type: "region" }).of(code) ?? code,
      goalId: goal.id,
      kind,
      languageFlag: code.toLowerCase(),
      lessonVariety:
        kind === "contentCountry" ? getLessonVariety({ code, language: goal.language }) : null,
    },
    status: "offered",
  };
}
