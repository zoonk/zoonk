import { type ComponentType } from "react";
import { TeamShareCard } from "./team-share-card";

/** What the teams' site pictures here: its pages draw the rest themselves. */
export const TEAM_SCREENS: Readonly<Record<string, ComponentType>> = {
  "team-share-card": TeamShareCard,
};
