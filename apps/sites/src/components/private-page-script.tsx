import {
  PRIVATE_PAGE_ATTRIBUTE,
  PRIVATE_PAGE_COOKIE,
  type PrivatePageHint,
} from "@/lib/private-page-hint";
import { InlineScript } from "@zoonk/ui/components/inline-script";

const HINTS: PrivatePageHint[] = ["made", "setup"];

/** Runs before the page paints, so a private page's first HTML already has its shape. */
export function PrivatePageScript() {
  return (
    <InlineScript
      script={`for(const hint of ${JSON.stringify(HINTS)})if(document.cookie.split("; ").includes(${JSON.stringify(`${PRIVATE_PAGE_COOKIE}=`)}+hint))document.documentElement.setAttribute(${JSON.stringify(PRIVATE_PAGE_ATTRIBUTE)},hint)`}
    />
  );
}
