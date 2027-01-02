import { usePlainDate } from "@/components/given/day";
import { toFacePerson } from "@/components/look/to-face-person";
import { getGroupPath } from "@/lib/lead-paths";
import { type seePerson } from "@zoonk/core/teams/results/see-person";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { PageTitle } from "@zoonk/learn/_components/page";
import { type FacePerson, PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenPerson = z.output<typeof seePerson.output>;

const LEAD_SIZE = 22;

/** As `PlaceChildPage`'s `header`: somebody's face beside their name, and over it on a phone. */
export function PersonHead({
  children,
  face,
  name,
}: {
  /** One line under their name. */
  children?: React.ReactNode;
  face: FacePerson;
  name: string;
}) {
  return (
    <header
      className="flex flex-col items-center gap-4 text-center sm:flex-row sm:gap-7 sm:text-start"
      data-slot="person-head"
    >
      <PersonFace isNamed person={face} size="clamp(6.5rem, 12vw, 7.5rem)" />
      <div className="flex min-w-0 flex-col items-center gap-2 sm:items-start">
        <PageTitle className="long-words wrap-anywhere">{name}</PageTitle>
        {children}
      </div>
    </header>
  );
}

/** Each of their teams with whoever leads it, and only what's different about them now. */
export function PersonPlaces({
  awayUntil,
  company,
  groups,
  isAway,
  lastDay,
  today,
}: Pick<SeenPerson, "awayUntil" | "groups" | "isAway" | "today"> & {
  company: string;
  /** For whoever runs the company alone. */
  lastDay: string | null;
}) {
  const t = useExtracted();
  const toDate = usePlainDate(today);

  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-base sm:justify-start">
      {groups.map(({ id, leads: [lead], name }) => (
        <span className="flex min-w-0 items-center gap-2" key={id}>
          <LearnLink
            className="hit-area hover:text-foreground relative hover:underline"
            href={getGroupPath(company, id)}
          >
            {name}
          </LearnLink>
          {lead && (
            <span className="flex items-center gap-1.5">
              <PersonFace isNamed person={toFacePerson(lead)} size={LEAD_SIZE} />
              {t({
                description:
                  "Beside somebody's team, after a small face: who leads it. {name} is a first name.",
                message: "{name} leads",
                values: { name: getFirstName(lead.name) },
              })}
            </span>
          )}
        </span>
      ))}
      {isAway && (
        <span className={CHIP_CLASS}>
          {awayUntil
            ? t({
                description: "Beside a person's name. {day} is a weekday or a date.",
                message: "Away until {day}",
                values: { day: toDate(awayUntil, "row") },
              })
            : t({ description: "Beside a person's name: they're on leave.", message: "Away" })}
        </span>
      )}
      {lastDay && (
        <span className={CHIP_CLASS}>
          {t({
            description: "Beside the name of somebody who is leaving the company. {day} is a date.",
            message: "Last day {day}",
            values: { day: toDate(new Date(lastDay), "row") },
          })}
        </span>
      )}
    </div>
  );
}
