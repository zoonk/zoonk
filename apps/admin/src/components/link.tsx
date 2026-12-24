import NextLink from "next/link";
import { type ComponentProps } from "react";

/**
 * Loads the whole page before the press, so it opens at once. `prefetch={false}` is only for an
 * address that does something when it's opened.
 */
export function Link({ prefetch = true, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={prefetch} />;
}
