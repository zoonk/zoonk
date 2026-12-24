import { type ComponentType } from "react";
import { AskAnswer } from "./school-ask";
import { CodeBr } from "./school-brazil";
import { CardsScan, PaperScan } from "./school-camera";
import { Attendance } from "./school-class";
import { TownContract } from "./school-contract";
import { ClassRecord } from "./school-diary";
import { AbsenceQuestion, FamilyReport, FamilyToday, MeetingTimes } from "./school-family";
import { ClassPlan, CodeUs, LibraryTyped } from "./school-library";
import { PrincipalToday } from "./school-principal";
import { AiSettings, ListRead, OwnRules } from "./school-setup";
import { SchoolShareCard } from "./school-share-card";
import { ClassGoal, NeedToTalk, PicturePassword, StudentToday } from "./school-student";
import { OfficialExams, TestResults } from "./school-tests";
import { SomethingToWrite } from "./school-writing";

/** The screens the schools' site pictures (`apps/schools/src/lib/pieces.ts`), and its share card. */
export const SCHOOL_SCREENS: Readonly<Record<string, ComponentType>> = {
  "school-absence": AbsenceQuestion,
  "school-ai": AiSettings,
  "school-ask": AskAnswer,
  "school-attendance": Attendance,
  "school-cards": CardsScan,
  "school-code-br": CodeBr,
  "school-code-us": CodeUs,
  "school-contract": TownContract,
  "school-diary": ClassRecord,
  "school-exams": OfficialExams,
  "school-family": FamilyToday,
  "school-goal": ClassGoal,
  "school-library": LibraryTyped,
  "school-list": ListRead,
  "school-meeting": MeetingTimes,
  "school-paper": PaperScan,
  "school-pictures": PicturePassword,
  "school-plan": ClassPlan,
  "school-principal": PrincipalToday,
  "school-report": FamilyReport,
  "school-results": TestResults,
  "school-rules": OwnRules,
  "school-share-card": SchoolShareCard,
  "school-student": StudentToday,
  "school-talk": NeedToTalk,
  "school-writing": SomethingToWrite,
};
