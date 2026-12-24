"use client";

import { useExtracted } from "next-intl";

/**
 * What each change or read is called in the history, as few words as say it. One that isn't here shows the
 * part of the records it's in, so add yours with the capability.
 */
export function useHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  const calendar = t("School calendar");
  const setup = t({ description: "The page that sets up one class.", message: "Class setup" });
  const teacher = t("Teacher changed");

  const grading = t({
    description: "A school's settings: the official curriculum it follows and how it marks.",
    message: "Curriculum and grading",
  });

  return {
    acceptAgreement: t("Agreement accepted"),
    addClassSubject: setup,
    addContact: t("Phone or email added"),
    addGuardian: t("Adult added"),
    addSchoolDays: calendar,
    addStudent: t("Student added"),
    addStudentsToClass: t("Students added"),
    askToCorrectAlert: t("Family asked to correct an alert"),
    bringCurriculum: grading,
    changeClass: setup,
    changeCustody: t("What an adult may do"),
    changeGrading: grading,
    changePerson: t("Details"),
    changeSchoolCrest: t("Crest"),
    changeSchoolLook: t("Name and color"),
    changeSignInSettings: t("How students sign in"),
    closeSchoolYear: t("School year closed"),
    dropDraftYear: t("Next year’s plan deleted"),
    dropRole: t("Role put back or deleted"),
    endRole: t("Role taken away"),
    exportHistory: t("History downloaded"),
    giveCourseToClass: t("Course given"),
    giveCourseToGrade: t("Course given"),
    giveRole: t("Role given"),
    inviteFamilies: t("Families invited"),
    inviteSchoolLeaders: t("Invited by Zoonk"),
    inviteStaff: t("Staff invited"),
    joinPeople: t("Two records joined"),
    joinSchool: t("Joined the school"),
    leaveSchool: t("Left the school"),
    makeClass: t("Class added"),
    makeClassCards: t("Cards printed"),
    makeNextYear: t("Next year planned"),
    moveStudent: t("Class changed"),
    openClassCode: t("Code for the board"),
    openClassPictures: t("Everyone’s pictures shown"),
    openFirstYear: t("School year opened"),
    openSchoolYear: t("School year opened"),
    openStudentCard: t("Card printed"),
    openStudentPictures: t("Pictures shown"),
    removeClass: t("Class removed"),
    removeClassSubject: setup,
    removeGuardian: t("Adult removed"),
    removeOwnCurriculum: grading,
    removeSchoolDays: calendar,
    saveHealthNote: t("Health note"),
    saveImport: t("List of people brought in"),
    saveRole: t("What a role sees"),
    seeCustody: t("What an adult may do"),
    setClassCurriculum: setup,
    setClassTeacher: teacher,
    setDayLength: calendar,
    setHolidayDate: calendar,
    setSchoolCycle: calendar,
    setSubjectHours: setup,
    setSubjectTeacher: teacher,
    setYearCurriculum: grading,
    setYearDates: calendar,
    splitPeople: t("Records taken apart"),
    splitYear: calendar,
    stopClassCode: t("Class code stopped: too many wrong tries"),
    stopContact: t("Phone or email stopped"),
    stopStudentKey: t("Sign-in stopped: too many wrong tries"),
    switchSchoolTool: t({
      description: "A school's settings: which parts of the app it uses.",
      message: "What your school uses",
    }),
    takeCourseFromClass: t("Course taken back"),
    takeCourseFromGrade: t("Course taken back"),
    undoEnrollmentChange: t("Class change undone"),
    undoImport: t("List of people taken back"),
  };
}
