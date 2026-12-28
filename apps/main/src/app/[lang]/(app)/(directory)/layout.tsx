import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";

/**
 * A list that's the same for everyone, with the reader's own part over it. That part comes with the
 * request, and so does the frame's answer about who reads: the catalog's, given once as its pages are
 * written, would never reach a frame drawn after that.
 */
export default function DirectoryLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      {children}
      <LearnerSummarySeed />
    </>
  );
}
