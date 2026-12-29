"use client";

import { LearnLink } from "@zoonk/learn/learn-link";

/** The app's own link, for a server component to draw round a piece both apps share. */
export function PersonLink(
  props: Pick<
    React.ComponentProps<typeof LearnLink>,
    "aria-label" | "children" | "className" | "href"
  >,
) {
  return <LearnLink {...props} />;
}
