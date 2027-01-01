"use client";

import { type ReactNode, createContext, use } from "react";
import { PageSection, PageSectionTitle } from "../_components/page";

export const OnboardingRailContext = createContext<ReactNode>(null);

export function useOnboardingRail(): ReactNode {
  return use(OnboardingRailContext);
}

export function OnboardingRailSection({
  children,
  id,
  title,
}: {
  children: ReactNode;
  id: string;
  title: string;
}) {
  return (
    <PageSection aria-labelledby={id}>
      <PageSectionTitle id={id}>{title}</PageSectionTitle>
      {children}
    </PageSection>
  );
}
