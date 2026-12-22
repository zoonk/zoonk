import { Page } from "@zoonk/learn/_components/page";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";

export function StatsPage({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <Page data-slot="stats-page" measure="list">
      <SectionPageHeader title={title} />
      {children}
    </Page>
  );
}
