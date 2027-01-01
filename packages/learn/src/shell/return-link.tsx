"use client";

import { LearnLink } from "../learn-link";
import { goBackOnClick } from "./app-history";

/** Back to the page as someone left it, instead of opening it again from its top. */
export function ReturnLink({ onClick, ...props }: React.ComponentProps<typeof LearnLink>) {
  return (
    <LearnLink
      {...props}
      onClick={(event) => {
        onClick?.(event);
        goBackOnClick(event);
      }}
    />
  );
}
