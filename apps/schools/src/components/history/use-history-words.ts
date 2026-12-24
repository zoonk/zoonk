"use client";

import { useExtracted } from "next-intl";

/**
 * What each change or read is called in the history, as few words as say it. One that isn't here shows the
 * part of the records it's in, so add yours with the capability.
 */
export function useHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    addContact: t("Phone or email added"),
    addGuardian: t("Adult added"),
    addStudent: t("Student added"),
    askToCorrectAlert: t("Family asked to correct an alert"),
    changeCustody: t("What an adult may do"),
    changePerson: t("Details"),
    changeSchoolCrest: t("Crest"),
    changeSchoolLook: t("Name and color"),
    changeSignInSettings: t("How students sign in"),
    dropRole: t("Role put back or deleted"),
    endRole: t("Role taken away"),
    exportHistory: t("History downloaded"),
    giveRole: t("Role given"),
    inviteFamilies: t("Families invited"),
    inviteStaff: t("Staff invited"),
    joinPeople: t("Two records joined"),
    joinSchool: t("Joined the school"),
    leaveSchool: t("Left the school"),
    makeClassCards: t("Cards printed"),
    moveStudent: t("Class changed"),
    openClassCode: t("Code for the board"),
    openClassPictures: t("Everyone’s pictures shown"),
    openStudentCard: t("Card printed"),
    openStudentPictures: t("Pictures shown"),
    removeGuardian: t("Adult removed"),
    saveHealthNote: t("Health note"),
    saveImport: t("List of people brought in"),
    saveRole: t("What a role sees"),
    seeCustody: t("What an adult may do"),
    splitPeople: t("Records taken apart"),
    stopClassCode: t("Class code stopped: too many wrong tries"),
    stopContact: t("Phone or email stopped"),
    stopStudentKey: t("Sign-in stopped: too many wrong tries"),
    undoImport: t("List of people taken back"),
  };
}
