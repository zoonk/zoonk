import { type ComponentType } from "react";
import {
  PersonCode,
  PersonInterests,
  PersonJob,
  PersonPage,
  PersonProjects,
  PersonSkill,
  PersonSkills,
  PersonSwitches,
} from "./person-demo";

/** Somebody invented, as the public site pictures them (`apps/main/src/lib/public/pieces.ts`). */
export const PERSON_SCREENS: Readonly<Record<string, ComponentType<{ name: string }>>> = {
  "person-code": PersonCode,
  "person-interests": PersonInterests,
  "person-job": PersonJob,
  "person-page": PersonPage,
  "person-projects": PersonProjects,
  "person-skill": PersonSkill,
  "person-skills": PersonSkills,
  "person-switches": PersonSwitches,
};
