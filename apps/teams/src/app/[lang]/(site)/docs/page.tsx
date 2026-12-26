import { GuidePage, getGuideMetadata } from "@/docs/guide-page";
import { FIRST_DOC } from "@zoonk/ui/lib/site-docs";

export const ensureStatic = "navigation";

export const generateMetadata = () => getGuideMetadata(FIRST_DOC);

export default function Page() {
  return <GuidePage slug={FIRST_DOC} />;
}
