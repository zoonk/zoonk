import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import { cn } from "@zoonk/ui/lib/utils";
import { MAIN_URL } from "@zoonk/utils/url";

/** Somebody's page is on zoonk.com, another site than the company's own. */
export function PersonAnchor({
  children,
  className,
  username,
  ...props
}: Omit<React.ComponentProps<"a">, "href"> & { username: string }) {
  return (
    <a
      className={cn(
        "focus-visible:ring-ring/50 rounded-sm outline-none hover:underline focus-visible:ring-[3px]",
        className,
      )}
      href={new URL(getPersonHref(username), MAIN_URL).toString()}
      rel="noopener"
      target="_blank"
      {...props}
    >
      {children}
    </a>
  );
}
