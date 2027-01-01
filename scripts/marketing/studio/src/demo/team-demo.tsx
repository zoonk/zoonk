import { type ComponentType } from "react";
import { TeamLook } from "./team-look";
import { TeamShareCard } from "./team-share-card";

/** The teams' site's share card, and the pieces its pages and the app draw with. */
export const TEAM_SCREENS: Readonly<Record<string, ComponentType>> = {
  "team-look": TeamLook,
  "team-share-card": TeamShareCard,
};
