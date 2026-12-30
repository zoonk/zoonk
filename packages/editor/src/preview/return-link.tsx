"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { goBackOnClick } from "@zoonk/learn/shell/app-history";

/** Goes back to the editor as they left it, instead of opening it again from its top. */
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
