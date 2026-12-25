import { type LearnerSummaryDay } from "@zoonk/core/learner/summary/learner-summary-contract";
import { type LearnTabMissions } from "@zoonk/learn/shell/learn-navigation";

export type TabMissionsReport = {
  day: LearnerSummaryDay;
  missions: LearnTabMissions;
  readAt: number;
  userId: string;
};

/** An older read never replaces a newer one. */
export type TabMissionsReports = Readonly<Record<string, TabMissionsReport>>;

export type TabMissionsScope = { day: LearnerSummaryDay; learnerId: string };

function toReportKey({ day, userId }: { day: LearnerSummaryDay; userId: string }): string {
  return `${userId}:${day.goalId}:${day.localDate}`;
}

export function addTabMissionsReport(
  reports: TabMissionsReports,
  report: TabMissionsReport,
): TabMissionsReports {
  const key = toReportKey(report);
  const held = reports[key];
  return held && held.readAt > report.readAt ? reports : { ...reports, [key]: report };
}

export function findTabMissionsReport({
  reports,
  scope,
}: {
  reports: TabMissionsReports;
  scope: TabMissionsScope | null;
}): TabMissionsReport | null {
  return scope ? (reports[toReportKey({ day: scope.day, userId: scope.learnerId })] ?? null) : null;
}
