"use client";

import { useExtracted } from "next-intl";

/** The plan a school pays, and its records taken out, kept or deleted. */
export function useRecordsHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  const bringing = t({
    description: "Somebody is getting a list of a school's people ready to bring in.",
    message: "List of people being prepared",
  });

  return {
    answerImport: bringing,
    askToCorrectAlert: t("Family asked to correct a health note"),
    changePlan: t("Plan changed"),
    changeSchoolStart: t("How the school works"),
    dropLateChange: t("Threw away what came late"),
    endHold: t("Records can be deleted again"),
    exportAttendance: t("Attendance downloaded"),
    exportClassReport: t("Class report downloaded"),
    exportStudents: t("List of students downloaded"),
    fillImport: bringing,
    forgetChildRecords: t("A student’s records deleted"),
    holdRecords: t("Records kept from being deleted"),
    keepLateChange: t("Kept what came late"),
    removeHealthNote: t("Health note removed"),
    saveHealthNote: t("Health note"),
    saveHomeAddress: t("Home address"),
    seeHealth: t("Health notes"),
    settleAskedAlert: t("Family’s health request answered"),
    startImport: bringing,
    takeChildRecords: t("A student’s records downloaded"),
    takeSchoolRecords: t("Everything downloaded, private records too"),
  };
}
