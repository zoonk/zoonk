import { VisitorStartBar } from "@/components/public/visitor-start";
import { ProvideLearnerSeed } from "@zoonk/learner-web/components/learner/learner-seed-provider";

/** Static for everyone and for search: its pages don't read the learner; the frame does, from the browser. */
export default function CatalogLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      {children}
      <VisitorStartBar />
      <ProvideLearnerSeed seed={null} />
    </>
  );
}
