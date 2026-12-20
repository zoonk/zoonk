"use client";

import { createContext, use, useLayoutEffect, useState } from "react";

const PlaceQuestionOption = createContext<((option: React.ReactNode) => void) | null>(null);
const PlacedQuestionOption = createContext<React.ReactNode>(null);

export function QuestionOptionProvider({ children }: { children: React.ReactNode }) {
  const [option, setOption] = useState<React.ReactNode>(null);

  return (
    <PlaceQuestionOption value={setOption}>
      <PlacedQuestionOption value={option}>{children}</PlacedQuestionOption>
    </PlaceQuestionOption>
  );
}

export function usePlacedQuestionOption() {
  return use(PlacedQuestionOption);
}

export function useQuestionOption(option: React.ReactNode) {
  const place = use(PlaceQuestionOption);

  useLayoutEffect(() => {
    if (option) {
      place?.(option);
      return () => place?.(null);
    }
  }, [option, place]);
}
