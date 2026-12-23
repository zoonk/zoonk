import { type ComponentType } from "react";
import { CardsScan, PaperScan } from "./school-camera";
import { Attendance, ReportComment, TestResults } from "./school-class";
import { AbsenceQuestion, FamilyReport, FamilyToday, MeetingTimes } from "./school-family";
import { ClassPlan, CodeBr, CodeUs, LibraryTyped } from "./school-library";
import { AskResults, PrincipalToday } from "./school-principal";
import { AiSettings, ListRead, OwnRules, TownContract } from "./school-setup";
import { SchoolShareCard } from "./school-share-card";
import { NeedToTalk, PicturePassword, StudentToday } from "./school-student";

/** The screens the schools' site pictures (`apps/schools/src/lib/pieces.ts`), and its share card. */
export const SCHOOL_SCREENS: Readonly<Record<string, ComponentType>> = {
  "school-absence": AbsenceQuestion,
  "school-ai": AiSettings,
  "school-ask": AskResults,
  "school-attendance": Attendance,
  "school-cards": CardsScan,
  "school-code-br": CodeBr,
  "school-code-us": CodeUs,
  "school-comment": ReportComment,
  "school-contract": TownContract,
  "school-family": FamilyToday,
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
};
