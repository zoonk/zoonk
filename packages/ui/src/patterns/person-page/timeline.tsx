import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { CompanyMark } from "../../components/company-mark";

type Kind = "school" | "work";

/** Past a person's photo (`PERSON_MARK_CLASS`), where every word beside and under it starts. */
export const PERSON_WORDS_CLASS = "sm:ps-29";

export type PersonBrand = {
  /** `#rrggbb`. */
  color: string | null;
  logo: string | null;
  name: string;
};

type PersonPlace = {
  brand: PersonBrand | null;
  kind: Kind;
  name: string;
  /** `isShown` is on one's own page alone, where a job others don't see is faint. */
  roles: readonly { id: string; isShown?: boolean }[];
};

const HIDDEN_CLASS = "opacity-50";

/** On the link `renderPlace` draws. */
export const PLACE_LINK_CLASS =
  "group hit-area focus-visible:ring-ring/50 relative min-w-0 rounded-sm outline-none focus-visible:ring-[3px]";

/** A linked company's own mark, or the first letter of its name, as tall as the line. */
function PlaceName({ brand, name }: Pick<PersonPlace, "brand" | "name">) {
  return (
    <span className="flex min-w-0 gap-2">
      <CompanyMark
        className={cn("size-5", !brand && "bg-muted text-muted-foreground")}
        color={brand?.color}
        isTiny
        logo={brand?.logo}
        name={name}
      />
      <span className="min-w-0 wrap-break-word group-hover:underline" data-slot="timeline-place">
        {name}
      </span>
    </span>
  );
}

function Part({ add, places }: { add?: React.ReactNode; places: React.ReactNode[] }) {
  // Twice what's between two jobs at one place, or a job alone on its line belongs to neither.
  const gap = add ? "gap-10" : "gap-7";

  return (
    <div className={cn("flex flex-col", gap)}>
      {places.length > 0 && <ol className={cn("flex flex-col", gap)}>{places}</ol>}
      {add && <div className={cn("flex flex-wrap gap-2", PERSON_WORDS_CLASS)}>{add}</div>}
    </div>
  );
}

/**
 * Where someone worked, newest first, each company once over every job they had there. Then where
 * they studied, under a title of its own: in one line of time a degree reads as one more job.
 */
export function Timeline<Place extends PersonPlace>({
  add,
  children,
  className,
  education,
  places,
  renderPlace,
}: {
  /** On one's own page: what adds one more to each part. */
  add?: { school: React.ReactNode; work: React.ReactNode };
  /** Draws one job or course. `heading` names the place, over the first of them there. */
  children: (row: {
    heading: React.ReactNode;
    place: Place;
    role: Place["roles"][number];
  }) => React.ReactNode;
  className?: string;
  /** The title over where they studied. */
  education: string;
  places: readonly Place[];
  /** The place's name as a link, where it has a page and the job under it opens nothing. */
  renderPlace?: (row: { name: React.ReactNode; place: Place }) => React.ReactNode;
}) {
  const draw = (kind: Kind) =>
    places
      .filter((place) => place.kind === kind)
      .map((place) => {
        const Heading = kind === "school" ? "h3" : "h2";
        const name = <PlaceName brand={place.brand} name={place.name} />;

        const heading = (
          <Heading
            className={cn(
              "text-muted-foreground flex pb-1 text-sm transition-opacity",
              place.roles.every(({ isShown }) => isShown === false) && HIDDEN_CLASS,
            )}
          >
            {renderPlace ? renderPlace({ name, place }) : name}
          </Heading>
        );

        return (
          // One's own jobs are pressed, so each has 44px that no other job's press reaches.
          <li className={cn("flex flex-col", add ? "gap-5" : "gap-3")} key={place.roles[0]?.id}>
            {place.roles.map((role, index) =>
              children({ heading: index === 0 && heading, place, role }),
            )}
          </li>
        );
      });

  const [work, schools] = [draw("work"), draw("school")];

  return (
    <div className={cn("flex flex-col", add ? "gap-16" : "gap-10", className)}>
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
          places={work}
        />
      )}
      {schools.length > 0 && (
        <section className="flex flex-col gap-5">
          <h2 className="text-section">{education}</h2>
          <Part add={add?.school} places={schools} />
        </section>
      )}
    </div>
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
 * One job or course. Its years have the photo's column to themselves (`PERSON_MARK_CLASS`), so every
 * word under a person's name starts where the name does. A phone has no room for that column, and
 * they end the title's line there.
 */
export function TimelineRole({
  children,
  className,
  confirmed,
  end,
  heading,
  isShown = true,
  kind,
  line,
  renderTitle,
  title,
  years,
}: {
  /** The work it led to. */
  children?: React.ReactNode;
  className?: string;
  confirmed?: string;
  /** What ends the title's line where the row opens the job, on one's own page. */
  end?: React.ReactNode;
  heading: React.ReactNode;
  isShown?: boolean;
  kind: Kind;
  line: string | null;
  /** The title, its check included, as what opens the job. */
  renderTitle?: (title: React.ReactNode) => React.ReactNode;
  title: string;
  years: string | null;
}) {
  const Title = kind === "school" ? "h4" : "h3";

  const words = (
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
    <div
      className={cn("relative isolate", PERSON_WORDS_CLASS, className)}
      data-slot="timeline-role"
    >
      {heading}
      <div className={cn("transition-opacity", !isShown && HIDDEN_CLASS)}>
        <div className="flex flex-wrap gap-x-3">
          <Title
            className="min-w-0 flex-1 basis-36 text-base font-medium tracking-tight text-balance wrap-break-word"
            data-slot="timeline-title"
          >
            {renderTitle ? renderTitle(words) : words}
          </Title>
          {years && (
            <span
              className="text-muted-foreground ms-auto text-sm leading-6 whitespace-nowrap tabular-nums sm:absolute sm:inset-s-0"
              data-slot="timeline-years"
            >
              {years}
            </span>
          )}
          {end && <span className="flex h-6">{end}</span>}
        </div>
        {line && (
          <p className="text-muted-foreground max-w-xl pt-1 text-sm text-pretty whitespace-pre-line">
            {line}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
