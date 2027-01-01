"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getGroupPath } from "@/lib/lead-paths";
import { type listGroups } from "@zoonk/core/teams/people/groups";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { useNewTeam } from "./new-team";

type Team = z.output<typeof listGroups.output>[number];

/** How many more there are is the number under them. */
const MOST_FACES = 3;

/** With what comes after them, two rows on a laptop. */
const FIRST_TEAMS = 7;

/** Every team on one page, for a company with more than fit over its people. */
const ALL_TEAMS_PATH = "/people?teams=all";

const CARD_CLASS =
  "focus-visible:ring-ring/50 press focus-visible:ring-inset flex min-h-28 w-36 shrink-0 flex-col rounded-xl p-4 text-start outline-none focus-visible:ring-[3px] sm:w-auto sm:shrink";

function TeamCard({ company, team: { faces, id, name, people } }: { company: string; team: Team }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <LearnLink
      className={cn(CARD_CLASS, "bg-muted/70 hover:bg-muted justify-between gap-4")}
      href={getGroupPath(company, id)}
    >
      {/* An empty team keeps the room of its faces. */}
      <span className="flex h-9">
        <FaceStack
          isNamed
          most={MOST_FACES}
          people={faces.slice(0, MOST_FACES).map((person) => toFacePerson(person))}
          size={36}
        />
      </span>
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="long-words line-clamp-2 min-w-0 font-medium wrap-anywhere">{name}</span>
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          <span aria-hidden="true">{format.number(people)}</span>
          <span className="sr-only">
            {t("{count, plural, one {# person} other {# people}}", { count: people })}
          </span>
        </span>
      </span>
    </LearnLink>
  );
}

function AddTeamCard({ company }: { company: string }) {
  const t = useExtracted();
  const { dialog, press } = useNewTeam({ company });

  return (
    <>
      <button
        className={cn(
          CARD_CLASS,
          "border-input text-muted-foreground hover:bg-muted/70 items-center justify-center gap-2 border border-dashed text-sm font-medium",
        )}
        onClick={press}
        type="button"
      >
        <PlusIcon aria-hidden="true" className="size-5" />
        {t({
          description: "On the last card of a company's teams, under a plus: makes one more.",
          message: "A team",
        })}
      </button>
      {dialog}
    </>
  );
}

/** Teams by the faces in them. On a phone they scroll sideways, so whoever is there is in sight under them. */
export function TeamCards({
  canAdd = true,
  company,
  isAll = false,
  teams,
}: {
  /** Whoever only leads some makes none. */
  canAdd?: boolean;
  company: string;
  /** The page is about them, so each is here. */
  isAll?: boolean;
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const hasMore = !isAll && teams.length > FIRST_TEAMS;

  // Those with the most people first, where some don't fit.
  const shown = hasMore
    ? teams.toSorted((a, b) => b.people - a.people).slice(0, FIRST_TEAMS)
    : teams;

  return (
    <section
      aria-label={t("Teams")}
      className={cn(
        "grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]",
        // The names read aloud are placed by it, or they'd make the page as wide as the whole row.
        !isAll &&
          "relative -mx-(--page-gutter) flex overflow-x-auto px-(--page-gutter) sm:mx-0 sm:grid sm:overflow-visible sm:px-0",
        isAll && "*:w-auto",
      )}
    >
      {shown.map((team) => (
        <TeamCard company={company} key={team.id} team={team} />
      ))}
      {hasMore ? (
        <LearnLink
          className={cn(
            CARD_CLASS,
            "hover:bg-muted/70 flex-row items-center justify-center gap-1 text-sm font-medium",
          )}
          href={getCompanyPath(company, ALL_TEAMS_PATH)}
        >
          {t({
            description: "After a company's largest teams: opens all of them.",
            message: "All {count, number} teams",
            values: { count: teams.length },
          })}
          <RowChevron />
        </LearnLink>
      ) : (
        canAdd && <AddTeamCard company={company} />
      )}
    </section>
  );
}
