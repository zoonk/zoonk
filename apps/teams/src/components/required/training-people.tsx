import { TeamBars } from "@/components/look/team-bars";
import { PeopleSearch } from "@/components/people/people-search";
import { getRequirementPath } from "@/lib/required-paths";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageSectionLink } from "@zoonk/learn/_components/page-section-link";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { normalizeString } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { type TrainingPerson, countTeams, getTeamOf, listPeople } from "./list-people";
import { type Requirement } from "./part-words";
import { TrainingFaces } from "./training-faces";

/** Past this many a page has a bar for each team in place of faces. */
export const MOST_FACES = 30;

const FACES_A_PAGE = 60;

const EVERYBODY = "all";
const NO_TEAM = "none";

/** Which people a training's address asks for. */
export type ShownPeople = { count: number; search: string; team: string | null };

type Query = Record<string, string[] | string | undefined>;

export function readShownPeople({ search, shown, team }: Query): ShownPeople {
  const count = Number(shown);

  return {
    count: Number.isSafeInteger(count) && count > FACES_A_PAGE ? count : FACES_A_PAGE,
    search: typeof search === "string" ? search : "",
    team: typeof team === "string" ? team : null,
  };
}

function getPeoplePath({
  company,
  count,
  search,
  team,
  trainingId,
}: Partial<ShownPeople> & { company: string; trainingId: string }): string {
  const query = new URLSearchParams({
    ...(team && { team }),
    ...(search && { search }),
    ...(count && { shown: String(count) }),
  });

  return `${getRequirementPath(company, trainingId)}${query.size > 0 ? `?${query}` : ""}`;
}

function pickPeople(required: Requirement, { search, team }: ShownPeople): TrainingPerson[] {
  const teamOf = getTeamOf(required);
  const words = normalizeString(search);

  return listPeople(required).filter(
    (person) =>
      (team === EVERYBODY || (teamOf(person) ?? NO_TEAM) === team) &&
      normalizeString(person.name).includes(words),
  );
}

function OneTeam({
  company,
  required,
  runs,
  shown,
}: {
  company: string;
  required: Requirement;
  runs: boolean;
  shown: ShownPeople & { team: string };
}) {
  const t = useExtracted();
  const { groups, id: trainingId, remind, today } = required;
  const { count, search, team } = shown;
  const people = pickPeople(required, shown);
  const more = people.length - count;

  const getTitle = () => {
    if (team === EVERYBODY) {
      return t({ description: "Title over all the people at a company.", message: "Everyone" });
    }

    return (
      groups.find(({ id }) => id === team)?.name ??
      t({
        description: "In a list of a company's teams, last: the people who are in none of them.",
        message: "In no team",
      })
    );
  };

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{getTitle()}</PageSectionTitle>
        <PageSectionLink href={getRequirementPath(company, trainingId)}>
          {t({
            description: "A link. From one team's people back to the bars of every team.",
            message: "All teams",
          })}
        </PageSectionLink>
      </PageSectionHeader>
      {(search !== "" || people.length > MOST_FACES) && (
        <PeopleSearch path={getPeoplePath({ company, team, trainingId })} search={search} />
      )}
      <TrainingFaces
        company={company}
        day={remind.dueOn}
        people={people.slice(0, count)}
        runs={runs}
        today={today}
        trainingId={trainingId}
      />
      {people.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("Nobody by that name")}</p>
      )}
      {more > 0 && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={getPeoplePath({ company, count: count + FACES_A_PAGE, search, team, trainingId })}
          scroll={false}
        >
          {t({
            description: "A button under some of the people of a team: shows the next ones.",
            message: "Show more",
          })}
        </LearnLink>
      )}
    </PageSection>
  );
}

export function TrainingPeople({
  company,
  required,
  runs,
  shown: { team, ...shown },
}: {
  company: string;
  required: Requirement;
  runs: boolean;
  shown: ShownPeople;
}) {
  const { id: trainingId, remind, today } = required;
  const people = listPeople(required);

  if (people.length === 0) {
    return null;
  }

  if (people.length <= MOST_FACES) {
    return (
      <TrainingFaces
        company={company}
        day={remind.dueOn}
        isLine
        people={people}
        runs={runs}
        today={today}
        trainingId={trainingId}
      />
    );
  }

  return team ? (
    <OneTeam company={company} required={required} runs={runs} shown={{ ...shown, team }} />
  ) : (
    <TeamBars
      teams={countTeams(required).map((one) => ({
        ...one,
        open: { href: getPeoplePath({ company, team: one.id ?? NO_TEAM, trainingId }) },
      }))}
    />
  );
}

/** Everybody a training counts, to look somebody up by name. */
export function getEverybodyPath({
  company,
  trainingId,
}: {
  company: string;
  trainingId: string;
}): string {
  return getPeoplePath({ company, team: EVERYBODY, trainingId });
}
