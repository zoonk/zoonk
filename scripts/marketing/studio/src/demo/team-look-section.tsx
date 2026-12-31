import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { type ReactNode } from "react";

export function LookSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <PageSection className="gap-5 pt-6">
      <PageSectionTitle>{title}</PageSectionTitle>
      {children}
    </PageSection>
  );
}
