import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import { WEEKLY_TRICKSTER_QUESTIONS } from "../../checkpoints/checkpoint-rules";
import { getMockWeeks, isMockWeek } from "./mock-days";
import {
  type StudyCalendar,
  addDays,
  getStartOfWeek,
  getStudyMinutes,
  hasStudyTimeAfterWeeklyEvent,
  toIsoDate,
} from "./plan-calendar";
import { getDayLearningShare } from "./plan-phases";
import { type PracticeBias } from "./plan-state";
import { DEFAULT_LESSON_MINUTES } from "./plan-units";
import { type DayShape, type FixedEvent } from "./schedule-units";
import { mockEvent } from "./short-exam-plan";

export const WEEKLY_CHECKPOINT_MINUTES = getCheckpointMinutes(WEEKLY_TRICKSTER_QUESTIONS);

function getWeeklyEvent({ date, minutes, mock }: { date: Date; minutes: number; mock: boolean }) {
  if (mock) {
    return mockEvent({ date, fullLength: false, minutes, replacesDay: true });
  }

  const key = `checkpoint:${toIsoDate(date)}`;

  return {
    key,
    kind: "checkpoint" as const,
    minutes,
    replacesDay: false,
    title: "",
    weeklyActivity: "trickster" as const,
  };
}

export function createLearnDays({
  calendar,
  checkpointMinutes = WEEKLY_CHECKPOINT_MINUTES,
  conversationMinutes,
  eventWeekday,
  mockMinutes = null,
  practiceBias,
  start,
  planStart = start,
  targetDate,
}: {
  calendar: StudyCalendar;
  practiceBias: PracticeBias;
  checkpointMinutes?: number;
  conversationMinutes?: number;
  eventWeekday: number;
  mockMinutes?: number | null;
  start: Date;
  planStart?: Date;
  targetDate: Date | null;
}): (date: Date) => DayShape {
  const firstCheckpoint = addDays(start, DAYS_PER_WEEK);
  const every = mockMinutes === null ? 1 : getMockWeeks({ calendar, minutes: mockMinutes });
  const weekly = { minutes: mockMinutes ?? checkpointMinutes, mock: mockMinutes !== null };

  const requiredRoom =
    targetDate === null && !weekly.mock ? weekly.minutes + DEFAULT_LESSON_MINUTES : 0;

  const isOpen = (date: Date) => targetDate === null || date < targetDate;

  const holdsFight = (date: Date) =>
    isOpen(date) &&
    date >= firstCheckpoint &&
    date.getUTCDay() === eventWeekday &&
    hasStudyTimeAfterWeeklyEvent({ calendar, date, minutes: requiredRoom }) &&
    isMockWeek({ date, every, firstMockDay: firstCheckpoint });

  const conversations = new Map<number, number | undefined>();

  function holdsConversation(date: Date, minutes: number): boolean {
    const monday = getStartOfWeek(date);
    const week = monday.getTime();

    if (!conversations.has(week)) {
      const dates = Array.from({ length: DAYS_PER_WEEK }, (_, offset) => addDays(monday, offset));

      const day = dates.findLast(
        (candidate) =>
          candidate >= firstCheckpoint &&
          isOpen(candidate) &&
          candidate.getUTCDay() !== eventWeekday &&
          getStudyMinutes({ calendar, date: candidate }) >= minutes,
      );

      conversations.set(week, day?.getTime());
    }

    return conversations.get(week) === date.getTime();
  }

  return (date) => {
    const open = isOpen(date);
    const events: FixedEvent[] = holdsFight(date) ? [getWeeklyEvent({ ...weekly, date })] : [];

    if (conversationMinutes && holdsConversation(date, conversationMinutes)) {
      events.push({
        key: `checkpoint:${toIsoDate(date)}`,
        kind: "checkpoint",
        minutes: conversationMinutes,
        replacesDay: false,
        title: "",
        weeklyActivity: "conversation",
      });
    }

    return {
      events,
      minutes: open ? getStudyMinutes({ calendar, date }) : 0,
      open,
      phase: null,
      share: getDayLearningShare({ date, open, practiceBias, start: planStart }),
    };
  };
}
