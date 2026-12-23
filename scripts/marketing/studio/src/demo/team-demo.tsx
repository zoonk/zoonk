import { type ComponentType } from "react";
import {
  ApproveCourse,
  CourseDraft,
  CourseStart,
  GivenCourses,
  OwnAi,
  OwnCourses,
  ZoonkCourses,
} from "./team-courses";
import { FormulaLesson } from "./team-lesson";
import {
  BillingPage,
  FirstDay,
  NewHire,
  PersonPage,
  RequiredCourse,
  RequiredLibrary,
  WhatTheySee,
} from "./team-people";
import {
  ColleagueAnswers,
  ColleaguePlays,
  HotelCall,
  HotelCallEnd,
  OwnSituation,
  SituationPage,
  SofaCall,
  SofaCallEnd,
} from "./team-practice";
import { TeamShareCard } from "./team-share-card";

/** The screens the teams' site pictures (`apps/teams/src/lib/pieces.ts`), and its share card. */
export const TEAM_SCREENS: Readonly<Record<string, ComponentType>> = {
  "team-approve": ApproveCourse,
  "team-billing": BillingPage,
  "team-call": SofaCall,
  "team-call-ended": SofaCallEnd,
  "team-colleague-answers": ColleagueAnswers,
  "team-colleague-plays": ColleaguePlays,
  "team-course-draft": CourseDraft,
  "team-course-start": CourseStart,
  "team-courses": GivenCourses,
  "team-first-day": FirstDay,
  "team-library": RequiredLibrary,
  "team-new-hire": NewHire,
  "team-own-ai": OwnAi,
  "team-own-courses": OwnCourses,
  "team-own-situation": OwnSituation,
  "team-person": PersonPage,
  "team-required": RequiredCourse,
  "team-sales-call": HotelCall,
  "team-sales-end": HotelCallEnd,
  "team-share-card": TeamShareCard,
  "team-situation": SituationPage,
  "team-what-they-see": WhatTheySee,
  "team-zoonk-courses": ZoonkCourses,
  "team-zoonk-lesson": FormulaLesson,
};
