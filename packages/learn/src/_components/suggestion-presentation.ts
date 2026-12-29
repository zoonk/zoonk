"use client";

import { createContext } from "react";

export type Presentation = "line" | "panel" | "sheet";

export const PresentationContext = createContext<Presentation>("panel");

/** In a list of rows a suggestion is one of them at every width, and opens its sheet. */
export const SuggestionRows = createContext(false);
