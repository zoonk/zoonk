"use client";

import { useExtracted } from "next-intl";
import { useFamilyHistoryWords } from "./use-family-history-words";
import { useMarksHistoryWords } from "./use-marks-history-words";

/**
 * What each change or read is called in the history, as few words as say it. One that isn't here shows the
 * part of the records it's in, so add yours with the capability.
 */
export function useHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const families = useFamilyHistoryWords();
  const marks = useMarksHistoryWords();
  const talk = t("Weekly talk");

  const calendar = t("School calendar");
  const setup = t({ description: "The page that sets up one class.", message: "Class setup" });
  const teacher = t("Teacher changed");
  const test = t("Test being made");

  const grading = t({
    description: "A school's settings: the official curriculum it follows and how it marks.",
    message: "Curriculum and grading",
  });

  return {
    ...families,
    ...marks,
    acceptAgreement: t("Agreement accepted"),
    addClassSubject: setup,
    addContact: t("Phone or email added"),
    addGuardian: t("Adult added"),
    addSchoolDays: calendar,
    addStudent: t("Student added"),
    addStudentsToClass: t("Students added"),
    addToTalk: talk,
    askToCorrectAlert: t("Family asked to correct an alert"),
    bringCurriculum: grading,
    changeAiSettings: t("Artificial intelligence"),
    changeCalmTime: grading,
    changeClass: setup,
    changeCustody: t("What an adult may do"),
    changeGrading: grading,
    changeHelpers: t("Who students can ask for"),
    changeNoteKinds: t({
      description: "A school's settings: the few choices of a note a teacher writes with one tap.",
      message: "Quick notes",
    }),
    changePerson: t("Details"),
    changeSchoolCrest: t("Crest"),
    changeSchoolLook: t("Name and color"),
    changeSignInSettings: t("How students sign in"),
    changeTest: test,
    checkAnswer: t("Student’s answer checked"),
    checkWork: t("Student’s work checked"),
    closeSchoolYear: t("School year closed"),
    draftTest: test,
    dropDraftYear: t("Next year’s plan deleted"),
    dropRole: t("Role put back or deleted"),
    dropTest: t("Test deleted"),
    endRole: t("Role taken away"),
    endTalk: talk,
    exportHistory: t("History downloaded"),
    exportResults: t("Results downloaded"),
    fixKey: t("Answer key of a test corrected"),
    giveCourseToClass: t("Course given"),
    giveCourseToGrade: t("Course given"),
    giveMoreTime: t("More time in a test"),
    giveRole: t("Role given"),
    giveTest: t("Test given"),
    giveWork: t("Work given"),
    goToStudent: t({
      description:
        "After a student's name: an adult said they're going to them, since they asked to talk.",
      message: "Someone went to find them",
    }),
    handInFor: t("Work handed in for a student"),
    heardInPerson: t("Student read to their teacher"),
    inviteFamilies: t("Families invited"),
    inviteSchoolLeaders: t("Invited by Zoonk"),
    inviteStaff: t("Staff invited"),
    joinPeople: t("Two records joined"),
    joinSchool: t("Joined the school"),
    leaveSchool: t("Left the school"),
    letGoAhead: t("Students can go ahead"),
    makeClass: t("Class added"),
    makeClassCards: t("Cards printed"),
    makeNextYear: t("Next year planned"),
    moveStudent: t("Class changed"),
    openBoard: t({
      description: "The class's screen at the front of the room.",
      message: "Board opened",
    }),
    openClassCode: t("Code for the board"),
    openClassPictures: t("Everyone’s pictures shown"),
    openFirstYear: t("School year opened"),
    openSchoolYear: t("School year opened"),
    openStudentCard: t("Card printed"),
    openStudentPictures: t("Pictures shown"),
    planTalk: talk,
    removeClass: t("Class removed"),
    removeClassSubject: setup,
    removeGuardian: t("Adult removed"),
    removeNote: t("Note taken back"),
    removeOwnCurriculum: grading,
    removeSchoolDays: calendar,
    rereadSheet: t("Answer on paper corrected"),
    saveHealthNote: t("Health note"),
    saveImport: t("List of people brought in"),
    saveNote: t("Note"),
    saveRole: t("What a role sees"),
    saveRoom: t({
      description: "What a class did in one lesson, saved from the teacher's phone.",
      message: "Lesson’s answers saved",
    }),
    saveSheet: t("Paper test read"),
    sayHowItWent: t("How a lesson went"),
    sayItHelped: talk,
    sayWeTalked: t({
      description:
        "After a student's name: an adult wrote that they talked, since the student asked to.",
      message: "Someone talked with them",
    }),
    seatNewcomer: t("New student placed"),
    seeAbsenceNotice: t({
      description: "[history] The letter the law asks for about a student's absences.",
      message: "Notice of absences",
    }),
    seeCustody: t("What an adult may do"),
    seeToTalk: talk,
    setClassCurriculum: setup,
    setClassTeacher: teacher,
    setDayLength: calendar,
    setHolidayDate: calendar,
    setSchoolCycle: calendar,
    setSubjectHours: setup,
    setSubjectTeacher: teacher,
    setYearCurriculum: grading,
    setYearDates: calendar,
    showOnBoard: t({
      description: "The class's screen at the front of the room.",
      message: "Shown on the board",
    }),
    splitPeople: t("Records taken apart"),
    splitYear: calendar,
    stopClassCode: t("Class code stopped: too many wrong tries"),
    stopContact: t("Phone or email stopped"),
    stopStudentKey: t("Sign-in stopped: too many wrong tries"),
    swapSheets: t("Two students’ tests swapped"),
    switchSchoolTool: t({
      description: "A school's settings: which parts of the app it uses.",
      message: "What your school uses",
    }),
    takeAttendance: t("Attendance"),
    takeBackWork: t("Work taken back"),
    takeCourseFromClass: t("Course taken back"),
    takeCourseFromGrade: t("Course taken back"),
    tickTalk: talk,
    undoEnrollmentChange: t("Class change undone"),
    undoImport: t("List of people taken back"),
  };
}
