"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { StateMark } from "@/components/results/state-mark";
import { findInMyTeamAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getPersonPath, getTrainingPath } from "@/lib/lead-paths";
import { PLACE_PATHS } from "@/lib/places";
import { type seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { getFirstName } from "@zoonk/utils/first-name";
import { searchByWords } from "@zoonk/utils/word-search";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { PracticeFace } from "../look/practice-face";
import { SearchFailed } from "../people/search-failed";
import { useFoundPeople } from "../people/use-found-people";
import { useStartsWords } from "../people/use-starts-words";

type Team = z.output<typeof seeMyTeam.output>;
type Thing = Team["things"][number];

const FACE_SIZE = 32;
const PICTURE_SIZE = 48;
/** So many at first, since the rest is one press or a name away. */
const MOST_ROWS = 30;

const NOBODY: Pick<Team, "people" | "things"> = { people: [], things: [] };

/** The names stay where they are while the courses scroll sideways. */
const NAME_CLASS = "bg-background sticky start-0 z-10 p-0 text-start font-medium";

function ThingHead({ company, thing }: { company: string; thing: Thing }) {
  const { id, kind, picture, title, who } = thing;

  const art = who ? (
    <PracticeFace person={who} size={PICTURE_SIZE} />
  ) : (
    <LessonPicture
      className="text-muted-foreground size-12 shrink-0"
      picture={picture}
      size={PICTURE_SIZE}
    />
  );

  const name = (
    <span className="text-muted-foreground line-clamp-2 text-xs font-medium text-balance wrap-break-word max-lg:sr-only">
      {title}
    </span>
  );

  return (
    <th
      className="px-1 pb-3 align-top font-normal lg:w-32"
      scope="col"
      style={{ minWidth: "3.5rem" }}
    >
      {kind === "training" ? (
        <LearnLink
          className="focus-visible:ring-ring/50 flex flex-col items-center gap-2 rounded-lg outline-none focus-visible:ring-[3px]"
          href={getTrainingPath(company, id)}
          prefetch="auto"
        >
          {art}
          {name}
        </LearnLink>
      ) : (
        <span className="flex flex-col items-center gap-2">
          {art}
          {name}
        </span>
      )}
    </th>
  );
}

/** By their first names, and whoever shares one by their whole name. */
function findShared(people: Team["people"]): ReadonlySet<string> {
  const byFirst = Map.groupBy(people, ({ name }) => getFirstName(name));
  return new Set([...byFirst].flatMap(([first, them]) => (them.length > 1 ? [first] : [])));
}

function PersonStates({
  company,
  isShared,
  person,
  things,
}: {
  company: string;
  /** Somebody else there has the same first name. */
  isShared: boolean;
  person: Team["people"][number];
  things: readonly Thing[];
}) {
  const toStarts = useStartsWords();
  const first = getFirstName(person.name);

  return (
    <tr className="border-border border-t">
      <th className={NAME_CLASS} scope="row">
        <LearnLink
          className="flex h-14 min-w-0 items-center gap-3 pe-3 text-sm hover:underline"
          href={getPersonPath(company, person.id)}
          prefetch="auto"
        >
          <PersonFace isNamed person={toFacePerson(person)} size={FACE_SIZE} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">
              {first}
              <span className={isShared ? undefined : "sr-only"}>
                {person.name.slice(first.length)}
              </span>
            </span>
            {person.startsOn && (
              <span className="text-muted-foreground truncate text-xs font-normal">
                {toStarts(person.startsOn)}
              </span>
            )}
          </span>
        </LearnLink>
      </th>
      {person.states.map((state, index) => (
        <td className="p-0" key={things[index]?.id}>
          <span className="flex justify-center">{state && <StateMark state={state} />}</span>
        </td>
      ))}
    </tr>
  );
}

function Grid({
  company,
  people,
  shared,
  things,
}: Pick<Team, "people" | "things"> & { company: string; shared: ReadonlySet<string> }) {
  const t = useExtracted();

  return (
    <div className="-mx-(--page-gutter,0px) -my-1 scrollbar-none overflow-x-auto overscroll-x-contain px-(--page-gutter,0px) py-1">
      <table className="border-collapse" style={{ minWidth: "min(100%, 44rem)" }}>
        <thead>
          <tr>
            <th className={NAME_CLASS} scope="col" style={{ minWidth: "8.5rem" }}>
              <span className="sr-only">{t({ id: "coworkers", message: "People" })}</span>
            </th>
            {things.map((thing) => (
              <ThingHead company={company} key={thing.id} thing={thing} />
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((person) => (
            <PersonStates
              company={company}
              isShared={shared.has(getFirstName(person.name))}
              key={person.id}
              person={person}
              things={things}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Whom somebody leads, down, and what they have, across. Never a score. It's read far more often than pressed, so each
 * name and course loads ahead only the frame of its page: all of them in full doubled what one visit to Home asks.
 */
export function TeamGrid({ company, groups, people, things, total }: Team & { company: string }) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const [isWhole, setIsWhole] = useState(false);

  const isLarge = total > MOST_ROWS;
  const isCut = total > people.length;

  const beyond = useFoundPeople({
    find: async (search) => {
      const seen = isCut && search.trim() ? await findInMyTeamAction(company, search) : NOBODY;

      // Each of theirs under the course it's about, since one may have been given meanwhile.
      return (
        seen &&
        seen.people.map((person) => ({
          ...person,
          states: things.map(
            ({ id }) => person.states[seen.things.findIndex((thing) => thing.id === id)] ?? null,
          ),
        }))
      );
    },
    search: typed,
  });

  const here = new Set(people.map(({ id }) => id));
  const all = [...people, ...(beyond.people ?? []).filter(({ id }) => !here.has(id))];
  const found = searchByWords(all, { search: typed, toText: ({ name }) => name });
  const shown = typed ? found : people.slice(0, isWhole ? undefined : MOST_ROWS);
  const more = typed ? 0 : total - shown.length;

  const [group, ...others] = groups;

  const title =
    group && others.length === 0
      ? group.name
      : t({ description: "The page of the team somebody leads.", message: "Team" });

  const search = t({ description: "The box over a list of people.", message: "Find somebody" });

  const moreWords = t({
    description: "[more-people] Ends a list of names that goes on.",
    id: "morePeople",
    message: "{count, number} more",
    values: { count: more },
  });

  if (people.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      {isLarge && (
        <InputGroup className="max-w-sm">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={search}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={search}
            type="search"
            value={typed}
          />
        </InputGroup>
      )}
      {beyond.failures > 0 && <SearchFailed failures={beyond.failures} onRetry={beyond.retry} />}
      <Grid company={company} people={shown} shared={findShared(all)} things={things} />
      {more > 0 &&
        (isWhole ? (
          <LearnLink
            className={buttonVariants({ className: "self-start", variant: "outline" })}
            href={getCompanyPath(company, PLACE_PATHS.team)}
          >
            {moreWords}
          </LearnLink>
        ) : (
          <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
            {moreWords}
          </Button>
        ))}
    </PageSection>
  );
}
