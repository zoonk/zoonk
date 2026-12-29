"use client";

import { StagesPageBar } from "../components/learn/stages-page-bar";
import { useIsTabRoot } from "./learn-tab-navigation";

export function FallbackPageBar() {
  return useIsTabRoot() ? null : <StagesPageBar />;
}
