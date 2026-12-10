import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { getActiveGoalLimit, getUsageRule } from "./limits";

function minutes(seconds: number | undefined): number | null {
  return seconds === undefined ? null : (seconds * MS_PER_SECOND) / MS_PER_MINUTE;
}

export function getFreePlanLimits() {
  const calls = getUsageRule({ kind: "conversation", tier: "free" });
  const lessons = getUsageRule({ kind: "lessonStart", tier: "free" });
  const mindMaps = getUsageRule({ kind: "mindMap", tier: "free" });
  const tutorMessages = getUsageRule({ kind: "tutorMessage", tier: "free" });
  const uploads = getUsageRule({ kind: "upload", tier: "free" });

  return {
    activeGoals: getActiveGoalLimit("free"),
    callMinutesPer30Days: minutes(calls.rolling30Days),
    callMinutesPerDay: minutes(calls.daySeconds),
    chapterMindMapsPer30Days: mindMaps.rolling30Days ?? null,
    chapterMindMapsPerDay: mindMaps.day ?? null,
    guestLessons: getUsageRule({ kind: "lessonStart", tier: "guest" }).total ?? null,
    lessonsPer30Days: lessons.rolling30Days ?? null,
    tutorMessagesPer30Days: tutorMessages.rolling30Days ?? null,
    tutorMessagesPerDay: tutorMessages.day ?? null,
    uploadsPer30Days: uploads.rolling30Days ?? null,
    uploadsPerDay: uploads.day ?? null,
  };
}
