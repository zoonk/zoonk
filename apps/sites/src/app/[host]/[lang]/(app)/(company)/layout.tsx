import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";

/** The company's own pages, open to everyone, in the learner's frame. */
export default function CompanyLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <>
      {children}
      <LearnerSummarySeed />
    </>
  );
}
