import { Skeleton } from "@zoonk/ui/components/skeleton";
import { LearnLink } from "../learn-link";

/** Whose place this is, by its mark (at `size-7`) and name; it opens the first page. */
export function PlaceIdentity({
  href,
  mark,
  name,
}: {
  href: string;
  mark: React.ReactNode;
  name: string;
}) {
  return (
    <LearnLink
      className="focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center gap-2.5 rounded-md px-1 outline-none focus-visible:ring-[3px]"
      href={href}
    >
      {mark}
      <span className="lg:text-compact line-clamp-2 min-w-0 text-sm leading-4 font-semibold tracking-tight">
        {name}
      </span>
    </LearnLink>
  );
}

export function PlaceIdentitySkeleton() {
  return (
    <span aria-hidden="true" className="flex min-w-0 items-center gap-2.5 px-1">
      <Skeleton className="size-7 shrink-0 rounded-[22%]" />
      <Skeleton className="h-3.5 w-24 rounded-sm" />
    </span>
  );
}
