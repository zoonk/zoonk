"use client";

import { useExtracted } from "next-intl";
import { useFamilyHistoryWords } from "./use-family-history-words";
import { useLeaderHistoryWords } from "./use-leader-history-words";
import { useMarksHistoryWords } from "./use-marks-history-words";
import { useRecordsHistoryWords } from "./use-records-history-words";
import { useRoundHistoryWords } from "./use-round-history-words";
import { useTeachingHistoryWords } from "./use-teaching-history-words";

/**
 * What each change or read is called in the history, as few words as say it. One that isn't here shows the
 * part of the records it's in, so add yours with the capability.
 */
export function useHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const families = useFamilyHistoryWords();
  const leader = useLeaderHistoryWords();
  const marks = useMarksHistoryWords();
  const records = useRecordsHistoryWords();
  const rounds = useRoundHistoryWords();
  const teaching = useTeachingHistoryWords();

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
    ...leader,
    ...marks,
    ...records,
    ...rounds,
    ...teaching,
    acceptAgreement: t("Agreement accepted"),
    addClassSubject: setup,
    addContact: t("Phone or email added"),
    addGuardian: t("Adult added"),
    addSchoolDays: calendar,
    addStudent: t("Student added"),
    addStudentsToClass: t("Students added"),
    agreeToLetStudentsIn: t("Student logins asked for"),
    answerTeacherAlone: t("A colleague said yes"),
    askAnotherColleague: t("Another colleague asked"),
    bringCurriculum: grading,
    changeAiSettings: t("Artificial intelligence"),
    changeCalmTime: grading,
    changeClass: setup,
    changeCustody: t("What an adult may do"),
    changeGrading: grading,
    changeHelpers: t("Who students can ask for"),
    changePerson: t("Details"),
    changeSchoolCrest: t("Crest"),
    changeSchoolLook: t("Name and color"),
    changeSignInSettings: t("How students log in"),
    changeStudentGrade: t("Grade level changed"),
    changeTest: test,
    changeTestDay: t("Day of a test changed"),
    checkAnswer: t("Student’s answer checked"),
    checkWork: t("Student’s work checked"),
    closeSchoolYear: t("School year closed"),
    closeStudentLogins: t("Student logins stopped"),
    draftFirstTest: test,
    draftTest: test,
    dropDraftYear: t("Next year’s plan deleted"),
    dropRole: t("Role put back or deleted"),
    dropTest: t("Test deleted"),
    emailClass: t("Class emailed how to log in"),
    endRole: t("Role taken away"),
    exportHistory: t("List of who did what downloaded"),
    fixKey: t("Answer key of a test corrected"),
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
    joinNetwork: t("Joined its network"),
    joinPeople: t("Two records joined"),
    joinSchool: t("Joined the school"),
    keepTestOpen: t("Test kept open longer"),
    leaveSchool: t("Left the school"),
    leaveStaff: t("Left the school"),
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
    openStudentLogins: t("Student logins opened"),
    openStudentPictures: t("Pictures shown"),
    removeClass: t("Class removed"),
    removeClassSubject: setup,
    removeGuardian: t("Adult removed"),
    removeNote: t("Note taken back"),
    removeOwnCurriculum: grading,
    removeSchoolDays: calendar,
    rereadSheet: t("Answer on paper corrected"),
    saveImport: t("List of people brought in"),
    saveNote: t("Note"),
    saveRole: t("What a role sees"),
    saveRoom: t({
      description: "What a class did in one lesson, saved from the teacher's phone.",
      message: "Lesson’s answers saved",
    }),
    saveSheet: t("Paper test read"),
    saveStage: t("How a child writes"),
    saveStudentEmails: t("Student’s email changed"),
    sayHowItWent: t("How a lesson went"),
    sayWeTalked: t({
      description:
        "After a student's name: an adult wrote that they talked, since the student asked to.",
      message: "Someone talked with them",
    }),
    seatNewcomer: t("New student placed"),
    seeCustody: t("What an adult may do"),
    setClassCurriculum: setup,
    setClassHours: setup,
    setClassTeacher: teacher,
    setDayLength: calendar,
    setHolidayDate: calendar,
    setSchoolCycle: calendar,
    setStagePhoto: t("Photo of what a child wrote"),
    setSubjectTeacher: teacher,
    setTeaching: teacher,
    setYearCurriculum: grading,
    setYearDates: calendar,
    showOnBoard: t({
      description: "The class's screen at the front of the room.",
      message: "Shown on the board",
    }),
    showStages: t("A child’s writing shown to their family"),
    splitPeople: t("Records taken apart"),
    splitYear: calendar,
    stopAnswering: t("A colleague stopped answering"),
    stopClassCode: t("Class code stopped: too many wrong tries"),
    stopContact: t("Phone or email stopped"),
    stopStudentKey: t("Login stopped: too many wrong tries"),
    swapSheets: t("Two students’ tests swapped"),
    switchSchoolTool: t({
      description: "A school's settings: which parts of the app it uses.",
      message: "What your school uses",
    }),
    takeAttendance: t("Attendance"),
    takeBackWork: t("Work taken back"),
    undoEnrollmentChange: t("Class change undone"),
    undoImport: t("List of people taken back"),
  };
}
