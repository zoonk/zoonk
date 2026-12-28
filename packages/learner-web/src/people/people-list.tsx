"use client";

import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { safeAsync } from "@zoonk/utils/error";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useTypedSearch } from "../lib/use-typed-search";
import { type PeoplePlace, loadPeopleAction, searchPeopleAction } from "./people-actions";
import { PEOPLE_GRID_CLASS, PersonCard } from "./person-card";
import { useMetPeople } from "./use-met-people";

/** Fewer than this are seen at a glance. */
const SEARCHED_FROM = 9;

export function PeopleGrid({ people }: { people: readonly PersonSummary[] }) {
  return (
    <ul className={PEOPLE_GRID_CLASS}>
      {useMetPeople(people).map((person) => (
        <li key={person.username}>
          <PersonCard line={person.now?.title ?? person.line} person={person} />
        </li>
      ))}
    </ul>
  );
}

function PeopleField({ onChange, value }: { onChange: (value: string) => void; value: string }) {
  const t = useExtracted();

  const label = t({
    description: "In the empty field that searches the people who work at a company.",
    message: "Name or job",
  });

  return (
    <InputGroup className="lg:w-96">
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        type="search"
        value={value}
      />
    </InputGroup>
  );
}

/** The people of a company or a product: a page of them at first, and the rest as they're asked for. */
export function PeopleList({
  isWhole: isFirstWhole,
  people: first,
  place,
}: {
  /** Whether `people` is everyone there is. */
  isWhole: boolean;
  people: readonly PersonSummary[];
  place: PeoplePlace;
}) {
  const t = useExtracted();
  const loadFailed = useChangeSaveFailed(t("That didn’t load. Try again."));
  const [query, setQuery] = useState("");
  const [more, setMore] = useState<PersonSummary[][]>([]);
  const [isLoading, startLoading] = useTransition();

  const found = useTypedSearch({
    query,
    search: (words) => searchPeopleAction({ brandSlug: place.brandSlug, query: words }),
  })?.result;

  const [isWhole, setIsWhole] = useState(isFirstWhole);

  const loadMore = () =>
    startLoading(async () => {
      const { data } = await safeAsync(() => loadPeopleAction({ ...place, page: more.length + 2 }));

      startLoading(() => {
        if (data) {
          setMore([...more, data.people]);
          setIsWhole(data.isLast);
        } else {
          loadFailed();
        }
      });
    });

  return (
    <div className="flex flex-col gap-7">
      {!place.productSlug && first.length >= SEARCHED_FROM && (
        <PeopleField onChange={setQuery} value={query} />
      )}
      {found?.length === 0 ? (
        <p className="text-sm" role="status">
          {t({
            description: "When nobody at a company has the name or the job somebody searched for.",
            message: "Nobody by that name or job.",
          })}
        </p>
      ) : (
        <PeopleGrid people={found ?? [...first, ...more.flat()]} />
      )}
      {!found && !isWhole && (
        <Button busy={isLoading} className="self-start" onClick={loadMore} variant="outline">
          {t("Show more")}
        </Button>
      )}
    </div>
  );
}
