"use client";

import {
  type AppliedFigure,
  type TeachingChangeAnswerView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { createContext } from "react";

export const AppliedFigures = createContext<AppliedFigure[]>([]);
export const UpdateFigure = createContext<
  ((stepId: string, decision: TeachingChangeAnswerView) => void) | null
>(null);
