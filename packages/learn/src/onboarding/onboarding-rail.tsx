"use client";

import { type ReactNode, createContext, use } from "react";
import { PageSectionTitle } from "../_components/page";

const OnboardingRailContext = createContext<ReactNode>(null);

export function OnboardingRailProvider({
  children,
  rail,
}: {
  children: ReactNode;
  rail: ReactNode;
}) {
  return <OnboardingRailContext value={rail}>{children}</OnboardingRailContext>;
}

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
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <PageSectionTitle id={id}>{title}</PageSectionTitle>
      {children}
    </section>
  );
}
