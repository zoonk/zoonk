import { createNavigation } from "next-intl/navigation";
import { type ComponentProps } from "react";
import { routing } from "./routing";

const { Link: IntlLink, getPathname, usePathname } = createNavigation(routing);

export { getPathname, usePathname };

/** Loads the whole page before the tap, so it opens at once: on its own, a link loads only the shell its route's links share. */
export function Link({ prefetch = true, ...props }: ComponentProps<typeof IntlLink>) {
  return <IntlLink {...props} prefetch={prefetch} />;
}
