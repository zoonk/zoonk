"use client";

import { type PersonTab } from "../person-tab-list";
import { OwnExperience } from "./own-experience";
import { OwnInterests } from "./own-interests";
import { OwnProjects } from "./own-projects";
import { OwnSkills } from "./own-skills";

const TABS = {
  experience: OwnExperience,
  interests: OwnInterests,
  projects: OwnProjects,
  skills: OwnSkills,
} satisfies Record<PersonTab, React.ComponentType>;

export function OwnTabContent({ tab }: { tab: PersonTab }) {
  const Content = TABS[tab];
  return <Content />;
}
