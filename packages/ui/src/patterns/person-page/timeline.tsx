import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { CompanyMark } from "../../components/company-mark";

type Kind = "school" | "work";

/** Past a person's photo (`PERSON_MARK_CLASS`), where every word beside and under it starts. */
export const PERSON_WORDS_CLASS = "sm:ps-29";

/** Jobs, or schools, and what adds one more. */
function Part({ add, roles }: { add?: React.ReactNode; roles: React.ReactNode[] }) {
  return (
    <div className="flex flex-col gap-6">
      {roles.length > 0 && <ol className="flex flex-col gap-5 sm:gap-6">{roles}</ol>}
      {add && <div className={cn("flex flex-wrap gap-2", PERSON_WORDS_CLASS)}>{add}</div>}
    </div>
  );
}

/**
 * Where someone worked, newest first, then where they studied, under a title of its own: in one line
 * of time a degree reads as one more job.
 */
export function Timeline<Place extends { kind: Kind }, Role>({
  add,
  children,
  className,
  education,
  places,
}: {
  /** On one's own page: what adds one more to each part. */
  add?: { school: React.ReactNode; work: React.ReactNode };
  /** Draws one job or course. */
  children: (row: { place: Place; role: Role }) => React.ReactNode;
  className?: string;
  /** The title over where they studied. */
  education: string;
  places: readonly (Place & { roles: readonly Role[] })[];
}) {
  const draw = (kind: Kind) =>
    places
      .filter((place) => place.kind === kind)
      .flatMap((place) => place.roles.map((role) => children({ place, role })));

  const [work, schools] = [draw("work"), draw("school")];

  return (
    <div className={cn("flex flex-col gap-10 sm:gap-12", className)}>
      {(work.length > 0 || add) && (
        <Part
          add={
            add && (
              <>
                {add.work}
                {schools.length === 0 && add.school}
              </>
            )
          }
          roles={work}
        />
      )}
      {schools.length > 0 && (
        <section className="flex flex-col gap-5">
          <h2 className="text-section">{education}</h2>
          <Part add={add?.school} roles={schools} />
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

/** On the link `renderPlace` draws. */
export const PLACE_LINK_CLASS =
  "group/place hit-area focus-visible:ring-ring/50 relative min-w-0 rounded-sm outline-none focus-visible:ring-[3px]";

/** Where it was: a linked company's own mark, or the first letter of its name, as tall as the line. */
function PlaceName({ brand, name }: { brand: PersonBrand | null; name: string }) {
  return (
    <span className="flex min-w-0 gap-2">
      <CompanyMark
        className={cn("size-5", !brand && "bg-muted text-muted-foreground")}
        color={brand?.color}
        isTiny
        logo={brand?.logo}
        name={name}
      />
      <span
        className="min-w-0 wrap-break-word group-hover/place:underline"
        data-slot="timeline-place"
      >
        {name}
      </span>
    </span>
  );
}

/** What the check beside a job means, for a screen reader: a role nobody confirmed has none. */
export function ConfirmedMark({ className, label }: { className?: string; label?: string }) {
  return (
    <BadgeCheckIcon
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("fill-success stroke-background size-4 shrink-0", className)}
      role={label ? "img" : undefined}
    />
  );
}

/**
 * One job or course: its title, then where it was. Its years have the photo's column to themselves
 * (`PERSON_MARK_CLASS`), so every word under a person's name starts where the name does. A phone has
 * no room for that column, and they end the place's line there.
 */
export function TimelineRole({
  children,
  className,
  confirmed,
  end,
  line,
  place: { brand, kind, name },
  renderPlace,
  renderTitle,
  title,
  years,
}: {
  /** The work it led to. */
  children?: React.ReactNode;
  className?: string;
  confirmed?: string;
  /** What ends the row where it opens the job, on one's own page. */
  end?: React.ReactNode;
  line: string | null;
  place: { brand: PersonBrand | null; kind: Kind; name: string };
  /** The place as a link, where it has a page and the row itself opens nothing. */
  renderPlace?: (place: React.ReactNode) => React.ReactNode;
  /** The title, its check included, as what opens the job. */
  renderTitle?: (title: React.ReactNode) => React.ReactNode;
  title: string;
  years: string | null;
}) {
  const Title = kind === "school" ? "h3" : "h2";
  const place = <PlaceName brand={brand} name={name} />;

  const heading = (
    <>
      {title}
      {confirmed && (
        <ConfirmedMark
          className="ms-1.5 inline-block -translate-y-px align-middle"
          label={confirmed}
        />
      )}
    </>
  );

  return (
    <li className={cn("relative isolate", PERSON_WORDS_CLASS, className)} data-slot="timeline-role">
      <div className="flex gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Title
            className="text-base font-medium tracking-tight wrap-break-word"
            data-slot="timeline-title"
          >
            {renderTitle ? renderTitle(heading) : heading}
          </Title>
          <div className="text-muted-foreground flex flex-wrap gap-x-4 text-sm">
            <span className="flex min-w-0 flex-1 basis-36">
              {renderPlace ? renderPlace(place) : place}
            </span>
            {years && (
              <span
                className="ms-auto whitespace-nowrap tabular-nums sm:absolute sm:inset-s-0 sm:top-0 sm:leading-5.75"
                data-slot="timeline-years"
              >
                {years}
              </span>
            )}
          </div>
          {line && (
            <p className="text-muted-foreground max-w-xl pt-1.5 text-sm text-pretty whitespace-pre-line">
              {line}
            </p>
          )}
        </div>
        {end}
      </div>
      {children}
    </li>
  );
}
