import { type ComponentType } from "react";
import { BillingPage } from "./team-billing";
import { HotelCallEnd, SofaCallEnd } from "./team-call-ends";
import { HotelCall, SofaCall } from "./team-calls";
import { CourseDraft, CourseStart } from "./team-course-making";
import { GivenCourses, OwnCourses, ZoonkCourses } from "./team-courses";
import { FirstDay, NewHire } from "./team-first-month";
import { FormulaLesson } from "./team-lesson";
import { TeamLook } from "./team-look";
import { ApproveCourse, OwnAi } from "./team-own-ai";
import { PersonPage } from "./team-person";
import { RequiredCourse, RequiredLibrary } from "./team-required";
import {
  RequiredBrazil,
  RequiredEurope,
  RequiredKingdom,
  RequiredStates,
} from "./team-required-places";
import { TeamShareCard } from "./team-share-card";
import { ColleagueAnswers, ColleaguePlays, OwnSituation, SituationPage } from "./team-situations";
import { WhoSeesWhat } from "./team-who-sees-what";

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
  "team-look": TeamLook,
  "team-new-hire": NewHire,
  "team-own-ai": OwnAi,
  "team-own-courses": OwnCourses,
  "team-own-situation": OwnSituation,
  "team-person": PersonPage,
  "team-required": RequiredCourse,
  "team-required-brazil": RequiredBrazil,
  "team-required-europe": RequiredEurope,
  "team-required-kingdom": RequiredKingdom,
  "team-required-states": RequiredStates,
  "team-sales-call": HotelCall,
  "team-sales-end": HotelCallEnd,
  "team-share-card": TeamShareCard,
  "team-situation": SituationPage,
  "team-what-they-see": WhoSeesWhat,
  "team-zoonk-courses": ZoonkCourses,
  "team-zoonk-lesson": FormulaLesson,
};
