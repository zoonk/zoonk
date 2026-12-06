"use client";

import { useExtracted } from "next-intl";
import { useFormatIsoDate, useFormatWeekday } from "../_utils/iso-date";
import { type GoalDateKind } from "../plan/goal-date-kind";
import {
  type ChangeOptions,
  type GoalDateMove,
  type PlanEffect,
  countLessons,
  getLessonLead,
  getTopicNames,
  useNames,
} from "./change-names";
import { useEndMoveText } from "./use-end-move-text";

const NAMED_IN_SENTENCE = 3;

type Consequence = { key: string; text: string; whole: boolean };

/** What a learner studies before their date, said for them and never for the lessons. */
function useLessonCountText() {
  const t = useExtracted();

  return {
    fewer: (count: number, dateKind: GoalDateKind): string => {
      if (dateKind === "exam") {
        return t(
          "{count, plural, one {You'll study # fewer lesson before your exam.} other {You'll study # fewer lessons before your exam.}}",
          { count },
        );
      }

      return dateKind === "goal"
        ? t(
            "{count, plural, one {You'll study # fewer lesson before your end date.} other {You'll study # fewer lessons before your end date.}}",
            { count },
          )
        : t(
            "{count, plural, one {You'll study # fewer lesson.} other {You'll study # fewer lessons.}}",
            { count },
          );
    },
    more: (count: number, dateKind: GoalDateKind): string => {
      if (dateKind === "exam") {
        return t(
          "{count, plural, one {You'll study # more lesson before your exam.} other {You'll study # more lessons before your exam.}}",
          { count },
        );
      }

      return dateKind === "goal"
        ? t(
            "{count, plural, one {You'll study # more lesson before your end date.} other {You'll study # more lessons before your end date.}}",
            { count },
          )
        : t(
            "{count, plural, one {You'll study # more lesson.} other {You'll study # more lessons.}}",
            { count },
          );
    },
  };
}

function useLessonConsequence() {
  const t = useExtracted();
  const listNames = useNames();
  const lessonCount = useLessonCountText();

  return function lessonConsequence({
    byDate,
    dateKind,
    effect,
  }: {
    byDate: boolean;
    dateKind: GoalDateKind;
    effect: PlanEffect;
  }): Consequence | null {
    const topicsOut = getTopicNames(effect.topicsLeftOut);
    const topicsIn = getTopicNames(effect.topicsAdded);
    const { added, removed } = countLessons(effect, byDate);
    const lead = byDate ? getLessonLead({ added, removed }) : null;

    if (topicsOut.length > 0) {
      return {
        key: "notInPlan",
        text: t(
          "{count, plural, one {{topics} won't be in your plan.} other {{topics} won't be in your plan.}}",
          {
            count: topicsOut.length,
            topics: listNames({ kind: "topics", limit: NAMED_IN_SENTENCE, names: topicsOut }),
          },
        ),
        whole: topicsOut.length <= NAMED_IN_SENTENCE && removed === 0,
      };
    }

    if (lead?.kind === "fewer") {
      return {
        key: "notInPlan",
        text: lessonCount.fewer(lead.count, dateKind),
        whole:
          added === 0 &&
          (effect.lessonsLeftOut ?? []).length + (effect.unwrittenLeftOut ?? []).length === 0,
      };
    }

    if (topicsIn.length > 0) {
      return {
        key: "added",
        text: t(
          "{count, plural, one {{topics} will be added to your plan.} other {{topics} will be added to your plan.}}",
          {
            count: topicsIn.length,
            topics: listNames({ kind: "topics", limit: NAMED_IN_SENTENCE, names: topicsIn }),
          },
        ),
        whole: topicsIn.length <= NAMED_IN_SENTENCE && added === 0 && removed === 0,
      };
    }

    return lead?.kind === "more"
      ? { key: "added", text: lessonCount.more(lead.count, dateKind), whole: removed === 0 }
      : null;
  };
}

function useEndConsequence() {
  const t = useExtracted();
  const endMoveText = useEndMoveText();

  return function endConsequence(effect: PlanEffect, goalDate?: GoalDateMove): Consequence | null {
    const end = endMoveText(effect);

    // A change that moves the goal's own date already says the date in its title.
    return end && !goalDate
      ? {
          key: "end",
          text: end.day
            ? t({
                description: '{after} and {before} are days, like "May 5".',
                message: "Your plan will end on {after} instead of {before}.",
                values: { after: end.after, before: end.before },
              })
            : t({
                description:
                  '{after} and {before} are a month and year, like "May 2027", or a year, like "2031".',
                message: "Your plan will end around {after} instead of {before}.",
                values: { after: end.after, before: end.before },
              }),
          whole: true,
        }
      : null;
  };
}

function useEventConsequence() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const weekdayName = useFormatWeekday();

  return function eventConsequence(effect: PlanEffect): Consequence | null {
    const [phase, ...otherPhases] = effect.phaseEnds ?? [];
    const weekly = effect.weeklyEvents;

    if (phase && otherPhases.length === 0 && phase.after !== phase.before) {
      return {
        key: `phase:${phase.name}`,
        text: t({
          description: '{after} and {before} are days, like "May 5".',
          message: "{phase} will end on {after} instead of {before}.",
          values: {
            after: formatDate(phase.after, "sentence"),
            before: formatDate(phase.before, "sentence"),
            phase: phase.name,
          },
        }),
        whole: true,
      };
    }

    if (effect.nextMock) {
      return {
        key: "nextMock",
        text: t({
          description: '{date} is a weekday and day, like "Monday, May 5".',
          message: "Your next mock exam will be on {date}.",
          values: { date: formatDate(effect.nextMock.after, "sentence", { weekday: true }) },
        }),
        whole: true,
      };
    }

    if (!weekly) {
      return null;
    }

    const day = weekdayName(weekly.after);

    return {
      key: "weekly",
      text:
        weekly.kind === "mock"
          ? t({
              description: '{day} is a weekday, like "Monday".',
              message: "Your mock exams will be on {day}.",
              values: { day },
            })
          : t({
              description: '{day} is a weekday, like "Monday".',
              message: "The Trickster will be on {day}.",
              values: { day },
            }),
      whole: true,
    };
  };
}

/** A switch the app offered says what it came from in the same sentence as what it does. */
export function useAudienceText() {
  const t = useExtracted();

  return function audienceText({ after, cause }: NonNullable<PlanEffect["audience"]>): string {
    const practitioner = after === "practitioner";

    if (cause === "background") {
      return practitioner
        ? t({
            description:
              "Offered after the learner said they work in the goal's field: what switching to lessons for someone in the field does",
            message:
              "From what you told us about your work, your next lessons will use the field's terms and cases. Finished lessons stay done.",
          })
        : t({
            description:
              "Offered after the learner said they're new to the goal's field: what switching to lessons for someone new to it does",
            message:
              "From what you told us about your work, your next lessons will explain the field's terms as they come up. Finished lessons stay done.",
          });
    }

    if (cause === "goDeeper" && practitioner) {
      return t({
        description:
          "Offered after the learner asked the tutor to go deeper several times: what switching to lessons for someone in the goal's field does",
        message:
          "You asked to go deeper a few times, so your next lessons will use the field's terms and cases. Finished lessons stay done.",
      });
    }

    if (cause === "hardLessons" && !practitioner) {
      return t({
        description:
          "Offered after the learner's first lessons went hard: what switching to lessons for someone new to the goal's field does",
        message:
          "Your first lessons were hard, so the next ones will explain the field's terms as they come up. Finished lessons stay done.",
      });
    }

    return practitioner
      ? t({
          description: "What switching to lessons for someone who works in the goal's field does",
          message:
            "Your next lessons will use the field's terms and cases. Finished lessons stay done.",
        })
      : t({
          description: "What switching to lessons for someone new to the goal's field does",
          message:
            "Your next lessons will explain the field's terms as they come up. Finished lessons stay done.",
        });
  };
}

function useAudienceConsequence() {
  const audienceText = useAudienceText();

  return function audienceConsequence(effect: PlanEffect): Consequence | null {
    return effect.audience
      ? { key: "audience", text: audienceText(effect.audience), whole: true }
      : null;
  };
}

/**
 * The one thing a learner would notice about a change: whom the lessons ahead are written for,
 * else what leaves the plan, else when it ends, else what joins it. `whole` is false when its row
 * says more than the sentence.
 */
export function usePlanChangeConsequence() {
  const audienceConsequence = useAudienceConsequence();
  const lessonConsequence = useLessonConsequence();
  const endConsequence = useEndConsequence();
  const eventConsequence = useEventConsequence();

  return function planChangeConsequence(
    effect: PlanEffect | null,
    { byDate = true, dateKind = "unknown", goalDate }: ChangeOptions = {},
  ): Consequence | null {
    if (!effect) {
      return null;
    }

    const audience = audienceConsequence(effect);

    if (audience) {
      return audience;
    }

    const lessons = lessonConsequence({ byDate, dateKind, effect });

    if (lessons?.key === "notInPlan") {
      return lessons;
    }

    return endConsequence(effect, goalDate) ?? lessons ?? eventConsequence(effect);
  };
}
