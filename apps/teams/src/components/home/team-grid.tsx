"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { StateMark } from "@/components/results/state-mark";
import { getPersonPath, getTrainingPath } from "@/lib/lead-paths";
import { type seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { getFirstName } from "@zoonk/utils/first-name";
import { searchByWords } from "@zoonk/utils/word-search";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { PracticeArt } from "./practice-art";

type Team = z.output<typeof seeMyTeam.output>;
type Thing = Team["things"][number];

const FACE_SIZE = 32;
const PICTURE_SIZE = 48;
/** So many at first, since the rest is one press or a name away. */
const MOST_ROWS = 30;

/** The names stay where they are while the courses scroll sideways. */
const NAME_CLASS = "bg-background sticky start-0 z-10 p-0 text-start font-medium";

function ThingHead({ company, thing }: { company: string; thing: Thing }) {
  const { id, kind, picture, title, who } = thing;

  const art = who ? (
    <PracticeArt size={`${PICTURE_SIZE}px`} who={who} />
  ) : (
    <LessonPicture
      className="text-muted-foreground size-12"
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
    <th className="px-2 pb-3 align-top font-normal lg:w-32" scope="col">
      {kind === "training" ? (
        <LearnLink
          className="focus-visible:ring-ring/50 flex flex-col items-center gap-2 rounded-lg outline-none focus-visible:ring-[3px]"
          href={getTrainingPath(company, id)}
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

function PersonStates({
  company,
  person,
  things,
}: {
  company: string;
  person: Team["people"][number];
  things: readonly Thing[];
}) {
  return (
    <tr className="border-border border-t">
      <th className={NAME_CLASS} scope="row">
        <LearnLink
          aria-label={person.name}
          className="flex h-14 min-w-0 items-center gap-3 pe-3 text-sm hover:underline"
          href={getPersonPath(company, person.id)}
        >
          <PersonFace isNamed person={toFacePerson(person)} size={FACE_SIZE} />
          <span className="truncate">{getFirstName(person.name)}</span>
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

function Grid({ company, people, things }: Pick<Team, "people" | "things"> & { company: string }) {
  const t = useExtracted();

  return (
    <div className="-mx-(--page-gutter,0px) scrollbar-none overflow-x-auto overscroll-x-contain px-(--page-gutter,0px)">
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
            <PersonStates company={company} key={person.id} person={person} things={things} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Whom somebody leads, down, and what they have, across. Never a score. */
export function TeamGrid({ company, groups, people, things }: Team & { company: string }) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const [isWhole, setIsWhole] = useState(false);

  const isLarge = people.length > MOST_ROWS;
  const found = searchByWords(people, { search: typed, toText: ({ name }) => name });
  const shown = isWhole || typed ? found : found.slice(0, MOST_ROWS);
  const more = found.length - shown.length;

  const [group, ...others] = groups;

  const title =
    group && others.length === 0
      ? group.name
      : t({ description: "The page of the team somebody leads.", message: "Team" });

  const search = t({ description: "The box over a list of people.", message: "Find somebody" });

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
      <Grid company={company} people={shown} things={things} />
      {more > 0 && (
        <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
          {t({
            description: "[more-people] Ends a list of names that goes on.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: more },
          })}
        </Button>
      )}
    </PageSection>
  );
}
