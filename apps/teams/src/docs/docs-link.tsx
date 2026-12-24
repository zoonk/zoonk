import { type DOCS_PATH } from "@/lib/site-paths";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type DocsLink } from "@zoonk/ui/components/site-docs";
import { type ComponentProps } from "react";

/** The guide's links in the reader's language. `docs.test.ts` checks that every address in it exists. */
export function GuideLink({ href, ...props }: ComponentProps<DocsLink>) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above: Markdown has no typed routes.
  return <Link href={href as typeof DOCS_PATH} {...props} />;
}
