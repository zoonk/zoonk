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

  const column = t({ description: "[history] A column of marks.", message: "Column of grades" });

  return {
    acceptAgreement: t("Agreement accepted"),
    addOwnContact: t("Family added a phone or email"),
    announceAbsence: t("Family said they’ll be away"),
    answerFamilyRequest: t("Answered a family’s request"),
    answerMessage: t("Family answered"),
    askForAdult: t("Family asked to change who picks up"),
    bookMeeting: t("Meeting booked"),
    bookTogether: t("Meetings booked"),
    callFamily: t("Called the family"),
    cancelMeeting: t("Meeting time taken out"),
    chooseLanguage: t("Family’s language"),
    offerMeetings: t("Times offered to families"),
    removeOwnContact: t("Family removed a phone or email"),
    sayWhereTheyAre: t("Wrote where a student is"),
    sendMessage: t("Message sent"),
    sendToSchool: t("Message to the whole school"),
    stopMessages: t("Family stopped messages"),
    takeBackMessage: t("Message taken back"),
    writeInTalk: t("Message sent"),
    writeToTeacher: t("Family wrote to a teacher"),
    addClassSubject: setup,
    addContact: t("Phone or email added"),
    addGuardian: t("Adult added"),
    addMarkColumn: column,
    addSchoolDays: calendar,
    addStudent: t("Student added"),
    addStudentsToClass: t("Students added"),
    askForMissing: t("Missing work asked for"),
    askToCorrectAlert: t("Family asked to correct an alert"),
    bringCurriculum: grading,
    changeCalmTime: grading,
    changeQuietHours: t("Messages to families"),
    changeClass: setup,
    changeClosedMark: t({
      description: "[history] A mark changed after its term was closed.",
      message: "Closed mark changed",
    }),
    changeCustody: t("What an adult may do"),
    changeGrading: grading,
    changeMarkColumn: column,
    changePerson: t("Details"),
    changeSchoolCrest: t("Crest"),
    changeSchoolLook: t("Name and color"),
    changeSignInSettings: t("How students sign in"),
    closeClassYear: t({
      description: "[history] Who passed the year in one class was written down.",
      message: "Class’s year closed",
    }),
    closeSchoolYear: t("School year closed"),
    closeTerm: t("Term closed"),
    decideYear: t({
      description: "[history] Teachers decided together about a student's year.",
      message: "Teachers’ decision",
    }),
    draftComments: t("Comments drafted with AI"),
    dropDraftYear: t("Next year’s plan deleted"),
    dropRole: t("Role put back or deleted"),
    endRole: t("Role taken away"),
    exportHistory: t("History downloaded"),
    giveCourseToClass: t("Course given"),
    giveCourseToGrade: t("Course given"),
    giveRole: t("Role given"),
    inviteFamilies: t("Families invited"),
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
    removeMarkColumn: t({
      description: "[history] A column of marks was taken out.",
      message: "Column removed",
    }),
    removeOwnCurriculum: grading,
    removeSchoolDays: calendar,
    saveBroughtResult: t({
      description: "[history] A result a student brought from another school.",
      message: "Result from their last school",
    }),
    saveComment: t({
      description: "[history] What a teacher wrote for a student's report.",
      message: "Report comment",
    }),
    saveHealthNote: t("Health note"),
    saveImport: t("List of people brought in"),
    saveMarks: t({ description: "[history] A student's mark.", message: "Grade" }),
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
    shareTerm: t({
      description: "[history] A class's results were shared with students and families.",
      message: "Results shared",
    }),
    splitPeople: t("Records taken apart"),
    splitYear: calendar,
    stopClassCode: t("Class code stopped: too many wrong tries"),
    stopContact: t("Phone or email stopped"),
    stopStudentKey: t("Sign-in stopped: too many wrong tries"),
    switchSchoolTool: t({
      description: "A school's settings: which parts of the app it uses.",
      message: "What your school uses",
    }),
    takeBackTerm: t({
      description: "[history] Results stopped from coming out before anyone saw them.",
      message: "Sharing stopped",
    }),
    takeCourseFromClass: t("Course taken back"),
    takeCourseFromGrade: t("Course taken back"),
    undoEnrollmentChange: t("Class change undone"),
    undoImport: t("List of people taken back"),
  };
}
