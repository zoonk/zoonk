import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { firstCharacter } from "../../lib/first-character";

/** Someone's work and school in one line of time, newest first, grouped by where it was. */
export function Timeline({ className, ...props }: React.ComponentProps<"ol">) {
  return <ol className={cn("flex flex-col gap-8 sm:gap-10", className)} {...props} />;
}

/** A place's logo, or the first letter of its name. */
export function PlaceMark({
  className,
  logo,
  name,
}: {
  className?: string;
  logo: string | null;
  name: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "@container-size relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[22%] font-semibold sm:size-14",
        logo
          ? "after:border-foreground/10 bg-white after:absolute after:inset-0 after:rounded-[inherit] after:border"
          : "bg-muted text-muted-foreground",
        className,
      )}
      data-slot="place-mark"
    >
      {logo ? (
        // oxlint-disable-next-line next/no-img-element -- The packages have no image service; it's a small icon we already store.
        <img alt="" className="size-full object-contain" src={logo} />
      ) : (
        <span className="text-[36cqw] leading-none">{firstCharacter(name).toUpperCase()}</span>
      )}
    </span>
  );
}

export function TimelinePlace({
  children,
  logo,
  name,
}: {
  children: React.ReactNode;
  logo: string | null;
  name: string;
}) {
  return (
    <li className="flex gap-4 sm:gap-5">
      <PlaceMark logo={logo} name={name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-muted-foreground text-sm font-medium wrap-break-word">{name}</h2>
        <div className="flex flex-col gap-6">{children}</div>
      </div>
    </li>
  );
}

/** The years sit at the end, and go under a title too long to share its line. */
export function TimelineRole({
  children,
  confirmed,
  line,
  title,
  years,
}: {
  /** The work it led to. */
  children?: React.ReactNode;
  /** What the check means, for a screen reader; a role nobody confirmed has none. */
  confirmed?: string;
  line: string | null;
  title: string;
  years: string | null;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <h3 className="min-w-0 text-base font-semibold tracking-tight wrap-break-word sm:text-lg sm:leading-6">
            {title}
            {confirmed && (
              <BadgeCheckIcon
                aria-label={confirmed}
                className="fill-success stroke-background ml-1.5 inline-block size-4.5 -translate-y-px align-middle"
                role="img"
              />
            )}
          </h3>
          {years && (
            <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
              {years}
            </span>
          )}
        </div>
        {line && (
          <p className="text-muted-foreground max-w-xl text-sm text-pretty sm:text-[0.9375rem] sm:leading-6">
            {line}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
