import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type MDXComponents } from "mdx/types";
import { type ComponentProps } from "react";

/** The terms link to this site's own pages ("/pricing"), which open in the language being read. */
function LocalizedAnchor({ children, href = "" }: ComponentProps<"a">) {
  return href.startsWith("/") ? <Link href={href}>{children}</Link> : <a href={href}>{children}</a>;
}

const components: MDXComponents = { a: LocalizedAnchor };

export function useMDXComponents(): MDXComponents {
  return components;
}
