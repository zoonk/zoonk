import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

/** What we understood of a company, for its own people to check: its mark, its name, what it offers. */
export function CompanyCard({
  children,
  hasLook = false,
  line,
  mark,
  name,
}: {
  /** What someone can do about it, such as fix it. */
  children?: ReactNode;
  /** It's drawn on the company's own page color, which can be as white as the screen around it. */
  hasLook?: boolean;
  line?: ReactNode;
  mark: ReactNode;
  name: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl px-5 py-8 text-center",
        hasLook ? "bg-background text-foreground border font-sans" : "bg-muted",
      )}
    >
      {mark}
      <span className="company-title text-2xl text-balance wrap-anywhere">{name}</span>
      {line && (
        <span className="text-muted-foreground max-w-sm text-base text-balance wrap-anywhere">
          {line}
        </span>
      )}
      {children}
    </div>
  );
}

/** The card while its website is read, so what we find lands where it was awaited. */
export function CompanyCardRoom({
  waiting = true,
  website,
}: {
  waiting?: boolean;
  website?: string;
}) {
  return (
    <CompanyCard
      line={
        <span
          aria-hidden="true"
          className="flex w-64 max-w-full flex-col items-center gap-2.5 py-1"
        >
          <Skeleton as="span" className="bg-foreground/10 h-3.5 w-full rounded-sm" />
          <Skeleton as="span" className="bg-foreground/10 h-3.5 w-3/5 rounded-sm" />
        </span>
      }
      mark={
        <span className="bg-background flex size-16 items-center justify-center rounded-[22%]">
          {waiting && <Spinner aria-hidden="true" className="size-5" />}
        </span>
      }
      name={website ?? <Skeleton as="span" className="bg-foreground/10 h-lh w-40 rounded-md" />}
    >
      <Skeleton as="span" className="bg-foreground/10 h-7.5 w-16 rounded-md" />
    </CompanyCard>
  );
}
