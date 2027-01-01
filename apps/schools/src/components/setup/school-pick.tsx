"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { PlusIcon, SchoolIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type FoundSchool } from "./use-official-schools";

const MAX_LENGTH = 120;
/** As many as the list shows, so theirs may be past them. */
const FULL = 6;

/** A school by its name: one of those its country lists, or the name as it was typed. */
export function SchoolPick({
  busy,
  formId,
  onOwn,
  onPick,
  onType,
  schools,
  typed,
}: {
  busy: boolean;
  /** Of the form, for the button pinned outside it. */
  formId: string;
  /** What they typed, which the list doesn't have. */
  onOwn: (name: string) => void;
  onPick: (school: FoundSchool) => void;
  onType: (typed: string) => void;
  schools: readonly FoundSchool[];
  typed: string;
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState<string | null>(null);
  const own = typed.trim();

  function goOn() {
    if (own && !busy) {
      onOwn(own);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      id={formId}
      onSubmit={(event) => {
        event.preventDefault();
        goOn();
      }}
    >
      <InputGroup className="keep-touch-size h-14 rounded-xl">
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label={t("Your school’s name")}
          autoComplete="organization"
          autoFocus
          className="text-lg md:text-lg"
          enterKeyHint="next"
          maxLength={MAX_LENGTH}
          onChange={(event) => onType(event.target.value)}
          spellCheck={false}
          value={typed}
        />
      </InputGroup>
      <StatusRegion className="sr-only">
        {schools.length > 0 &&
          t("{count, plural, one {# school} other {# schools}}", { count: schools.length })}
      </StatusRegion>
      {schools.length > 0 && (
        <ListGroup>
          {schools.map((school) => (
            <ListRowButton
              aria-busy={busy && picked === school.id}
              disabled={busy}
              key={school.id}
              onClick={() => {
                setPicked(school.id);
                onPick(school);
              }}
            >
              <ListRowIcon>
                <SchoolIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{school.name}</ListRowTitle>
                {school.town && <ListRowDescription>{school.town}</ListRowDescription>}
              </ListRowContent>
            </ListRowButton>
          ))}
          <ListRowButton chevron={false} disabled={busy} onClick={goOn}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "Under the schools a country lists, for one that isn't there.",
                  message: "Add “{name}”",
                  values: { name: own },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        </ListGroup>
      )}
      {schools.length === FULL && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under a full list of schools with the name somebody typed, when theirs isn't one of them.",
            message: "Not here? Type the town too.",
          })}
        </p>
      )}
    </form>
  );
}
