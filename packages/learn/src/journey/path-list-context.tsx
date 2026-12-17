"use client";

import { createContext, use } from "react";
import { type JourneyPathLinks } from "./journey-links";

/** Where a list of the path's stages opens its rows; with none (a plan just revealed) a row opens nothing. */
type PathList = { links: JourneyPathLinks | null };

const PathListContext = createContext<PathList>({ links: null });

export const PathListProvider = PathListContext.Provider;

export function usePathList(): PathList {
  return use(PathListContext);
}
