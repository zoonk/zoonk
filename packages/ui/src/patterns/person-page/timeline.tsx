import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { CompanyMark } from "../../components/company-mark";
import { firstCharacter } from "../../lib/first-character";

function Places(props: React.ComponentProps<"ol">) {
  return <ol className="flex flex-col gap-8 sm:gap-10" {...props} />;
}

/**
 * Where someone worked, newest first, then where they studied, under a title of its own: in one line
 * of time a degree reads as one more job.
 */
export function Timeline<Place extends { kind: "school" | "work" }>({
  add,
  children,
  className,
  education,
  places,
}: {
  /** On one's own page: what adds one more to each part. */
  add?: { school: React.ReactNode; work: React.ReactNode };
  /** Draws one place. */
  children: (place: Place) => React.ReactNode;
  className?: string;
  /** The title over where they studied. */
  education: string;
  places: readonly Place[];
}) {
  const work = places.filter(({ kind }) => kind === "work");
  const schools = places.filter(({ kind }) => kind === "school");

  return (
    <div className={cn("flex flex-col gap-12 sm:gap-16", className)}>
      {(work.length > 0 || add) && (
        <div className="flex flex-col gap-8 sm:gap-10">
          {work.length > 0 && <Places>{work.map((place) => children(place))}</Places>}
          {add && (
            <div className="flex flex-col gap-5">
              {add.work}
              {schools.length === 0 && add.school}
            </div>
          )}
        </div>
      )}
      {schools.length > 0 && (
        <section className="flex flex-col gap-5 sm:gap-6">
          <h2 className="text-section">{education}</h2>
          <div className="flex flex-col gap-8 sm:gap-10">
            <Places>{schools.map((place) => children(place))}</Places>
            {add?.school}
          </div>
        </section>
      )}
    </div>
  );
}

export type PersonBrand = {
  /** `#rrggbb`. */
  color: string | null;
  logo: string | null;
  name: string;
};

const PLACE_MARK_CLASS = "size-12 sm:size-14";

/** A linked company's own mark, or the first letter of the place's name. */
export function PlaceMark({
  brand,
  className,
  name,
}: {
  brand: PersonBrand | null;
  className?: string;
  name: string;
}) {
  return brand ? (
    <CompanyMark
      className={cn(PLACE_MARK_CLASS, className)}
      color={brand.color}
      logo={brand.logo}
      name={brand.name}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted text-muted-foreground @container-size flex shrink-0 items-center justify-center rounded-[22%] font-semibold",
        PLACE_MARK_CLASS,
        className,
      )}
      data-slot="place-mark"
    >
      <span className="text-[36cqw] leading-none">{firstCharacter(name).toUpperCase()}</span>
    </span>
  );
}

export function TimelinePlace({
  brand,
  children,
  name,
  renderName,
}: {
  brand: PersonBrand | null;
  children: React.ReactNode;
  name: string;
  /** Its name as a link, where the company has a page to open. */
  renderName?: (content: React.ReactNode) => React.ReactNode;
}) {
  const title = (
    <>
      <PlaceMark brand={brand} className="absolute inset-s-0 top-0" name={name} />
      {name}
    </>
  );

  return (
    <li className="relative min-h-12 ps-16 sm:min-h-14 sm:ps-19">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-muted-foreground text-sm font-medium wrap-break-word">
          {renderName ? renderName(title) : title}
        </h2>
        <div className="flex flex-col gap-6">{children}</div>
      </div>
    </li>
  );
}

/** What the check beside a job means, for a screen reader: a role nobody confirmed has none. */
export function ConfirmedMark({ className, label }: { className?: string; label?: string }) {
  return (
    <BadgeCheckIcon
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("fill-success stroke-background size-4.5 shrink-0", className)}
      role={label ? "img" : undefined}
    />
  );
}

type RoleWords = { confirmed?: string; line: string | null; title: string; years: string | null };

/**
 * One job or course. Its years sit at the end, and go under a title too long to share its line.
 * Spans alone, so on one's own page it can be a button.
 */
export function TimelineRoleWords({ confirmed, line, title, years }: RoleWords) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <span
          aria-level={3}
          className="min-w-0 text-base font-semibold tracking-tight wrap-break-word sm:text-lg sm:leading-6"
          role="heading"
        >
          {title}
          {confirmed && (
            <ConfirmedMark
              className="ml-1.5 inline-block -translate-y-px align-middle"
              label={confirmed}
            />
          )}
        </span>
        {years && (
          <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
            {years}
          </span>
        )}
      </span>
      {line && (
        <span className="text-muted-foreground max-w-xl text-sm text-pretty whitespace-pre-line sm:text-[0.9375rem] sm:leading-6">
          {line}
        </span>
      )}
    </span>
  );
}

export function TimelineRole({
  children,
  ...words
}: RoleWords & {
  /** The work it led to. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex">
        <TimelineRoleWords {...words} />
      </div>
      {children}
    </div>
  );
}
