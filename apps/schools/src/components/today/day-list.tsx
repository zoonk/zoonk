"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Toggle } from "@zoonk/ui/components/toggle";
import { normalizeForSearch } from "@zoonk/utils/string";
import { CircleAlertIcon, SearchIcon } from "lucide-react";
import { Fragment, useState } from "react";

/** As many as a laptop shows at once. With more, somebody looks for one by its name. */
const EASY_TO_SEE = 12;

type Row = {
  children: React.ReactNode;
  /** Something about it waits for whoever reads the list. */
  hasNeed: boolean;
  key: string;
  /** What it's found by. */
  name: string;
};

/** A day by school or by class, one row for each: a long one is searched, or cut to the ones that need something. */
export function DayList({
  rows,
  words,
}: {
  rows: readonly Row[];
  words: { find: string; needs: (count: number) => string; nothing: string; placeholder: string };
}) {
  const [typed, setTyped] = useState("");
  const [onlyNeeds, setOnlyNeeds] = useState(false);
  const needs = rows.filter(({ hasNeed }) => hasNeed).length;
  const asked = normalizeForSearch(typed);

  const shown = rows.filter(
    ({ hasNeed, name }) => (!onlyNeeds || hasNeed) && normalizeForSearch(name).includes(asked),
  );

  return (
    <>
      {rows.length > EASY_TO_SEE && (
        <div className="flex items-center gap-2">
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={words.find}
              autoComplete="off"
              onChange={(event) => setTyped(event.target.value)}
              placeholder={words.placeholder}
              type="search"
              value={typed}
            />
          </InputGroup>
          {needs > 0 && (
            <Toggle
              aria-label={words.needs(needs)}
              className="shrink-0"
              onPressedChange={setOnlyNeeds}
              pressed={onlyNeeds}
              variant="outline"
            >
              <CircleAlertIcon aria-hidden="true" className="text-warning" />
              {needs}
            </Toggle>
          )}
        </div>
      )}
      {shown.length > 0 ? (
        <ListGroup>
          {shown.map(({ children, key }) => (
            <Fragment key={key}>{children}</Fragment>
          ))}
        </ListGroup>
      ) : (
        <p className="text-muted-foreground text-sm">{words.nothing}</p>
      )}
    </>
  );
}
