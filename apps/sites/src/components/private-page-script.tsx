import { PRIVATE_PAGE_ATTRIBUTE, PRIVATE_PAGE_HINT } from "@/lib/private-page-hint";
import { InlineScript } from "@zoonk/ui/components/inline-script";

/** Runs before the page paints, so a private page's first HTML already has its bar. */
export function PrivatePageScript() {
  return (
    <InlineScript
      script={`document.documentElement.toggleAttribute(${JSON.stringify(PRIVATE_PAGE_ATTRIBUTE)},document.cookie.split("; ").includes(${JSON.stringify(PRIVATE_PAGE_HINT)}))`}
    />
  );
}
