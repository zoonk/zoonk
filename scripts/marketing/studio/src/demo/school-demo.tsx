import { type ComponentType } from "react";
import { AskAnswer } from "./school-ask";
import { CodeBr } from "./school-brazil";
import { CardsScan, PaperScan } from "./school-camera";
import { Attendance } from "./school-class";
import { CodeUs } from "./school-code";
import { ClassRecord } from "./school-diary";
import { AbsenceQuestion, FamilyReport, FamilyToday, MeetingTimes } from "./school-family";
import { GiveWork } from "./school-give";
import { ClassKeys } from "./school-keys";
import { DuolingoClasses, LanguageDay, LanguageWeek } from "./school-language";
import { ClassPlan, LibraryTyped } from "./school-library";
import { PrincipalToday } from "./school-principal";
import { AiSettings, ListRead, OwnRules, RulesElsewhere } from "./school-setup";
import { SchoolShareCard } from "./school-share-card";
import { ClassGoal, NeedToTalk, PicturePassword, StudentToday } from "./school-student";
import { TeacherToday } from "./school-teacher";
import { OfficialExams, TestResults } from "./school-tests";
import { TownToday } from "./school-town";

/** The screens the schools' site pictures (`apps/schools/src/lib/pieces.ts`), and its share card. */
export const SCHOOL_SCREENS: Readonly<Record<string, ComponentType>> = {
  "school-absence": AbsenceQuestion,
  "school-ai": AiSettings,
  "school-ask": AskAnswer,
  "school-attendance": Attendance,
  "school-cards": CardsScan,
  "school-code-br": CodeBr,
  "school-code-us": CodeUs,
  "school-diary": ClassRecord,
  "school-duolingo": DuolingoClasses,
  "school-exams": OfficialExams,
  "school-family": FamilyToday,
  "school-give": GiveWork,
  "school-goal": ClassGoal,
  "school-keys": ClassKeys,
  "school-language": LanguageWeek,
  "school-language-student": LanguageDay,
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
  "school-rules-elsewhere": RulesElsewhere,
  "school-share-card": SchoolShareCard,
  "school-student": StudentToday,
  "school-talk": NeedToTalk,
  "school-teacher": TeacherToday,
  "school-town": TownToday,
};
