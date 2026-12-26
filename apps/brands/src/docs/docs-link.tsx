import { Link } from "@/i18n/navigation";
import { type DocsLink } from "@zoonk/ui/components/site-docs";
import { type ComponentProps } from "react";

/** The guide's links in the reader's language. */
export function GuideLink(props: ComponentProps<DocsLink>) {
  return <Link {...props} />;
}
