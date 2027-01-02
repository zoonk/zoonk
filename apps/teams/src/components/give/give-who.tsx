"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { searchByWords } from "@zoonk/utils/word-search";
import { SearchIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GiveChoices } from "./give-actions";
import { FindSomebody, PickedPeople } from "./give-somebody";
import { type Draft, type GiveFrom } from "./giving";

const FACES = 3;
const FACE_SIZE = 32;
/** More teams than these are found by typing their name, so what comes after them stays near. */
const FEW_TEAMS = 8;
const PLACES = [0, 1, 2, 3];

const TILE_CLASS =
  "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-start text-sm font-medium outline-none transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50";

/** One team, or everybody: who they are at a glance, their name and how many. */
function WhoTile({
  children,
  count,
  isPicked,
  onChange,
  title,
}: {
  children: React.ReactNode;
  count: number;
  isPicked: boolean;
  onChange: (picked: boolean) => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <label
      className={cn(
        TILE_CLASS,
        isPicked ? "bg-muted ring-foreground ring-2" : "bg-muted/60 hover:bg-muted",
      )}
    >
      <input
        checked={isPicked}
        className="sr-only"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      {children}
      <span className="long-words min-w-0 flex-1 wrap-anywhere">{title}</span>
      <span className="text-muted-foreground font-mono text-xs font-normal tabular-nums">
        {t("{count, number}", { count })}
      </span>
    </label>
  );
}

function Tiles({
  draft,
  onChange,
  targets,
}: {
  draft: Pick<Draft, "everyone" | "groupIds">;
  onChange: (change: Partial<Draft>) => void;
  targets: GiveChoices["targets"];
}) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const isMany = targets.groups.length > FEW_TEAMS;

  const teams =
    isMany && typed.trim()
      ? searchByWords(targets.groups, { search: typed, toText: ({ name }) => name })
      : targets.groups;

  // The ones picked stay in sight whatever is typed.
  const shown = [
    ...targets.groups.filter(
      ({ id }) => !teams.some((team) => team.id === id) && draft.groupIds.includes(id),
    ),
    ...teams,
  ];

  const everyone = targets.everyone !== null && (
    <WhoTile
      count={targets.everyone}
      isPicked={draft.everyone}
      onChange={(picked) => onChange({ everyone: picked, groupIds: [], people: [] })}
      title={t({
        description: "Picks every person at the company, to give them something.",
        message: "Everyone",
      })}
    >
      <span className="bg-background text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full">
        <UsersIcon aria-hidden="true" className="size-4" />
      </span>
    </WhoTile>
  );

  return (
    <>
      {isMany && (
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Search teams")}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
            placeholder={t("Search teams")}
            type="search"
            value={typed}
          />
        </InputGroup>
      )}
      <div
        className={cn(
          "grid gap-2.5 sm:grid-cols-2",
          isMany && "-m-1 max-h-64 overflow-y-auto overscroll-contain p-1",
        )}
      >
        {isMany && everyone}
        {shown.map(({ faces, id, name, people }) => (
          <WhoTile
            count={people}
            isPicked={!draft.everyone && draft.groupIds.includes(id)}
            key={id}
            onChange={(picked) =>
              onChange({
                everyone: false,
                groupIds: picked
                  ? [...draft.groupIds, id]
                  : draft.groupIds.filter((other) => other !== id),
              })
            }
            title={name}
          >
            {faces.length > 0 && (
              <FaceStack
                isNamed
                most={FACES}
                people={faces.map((person) => toFacePerson(person))}
                size={FACE_SIZE}
              />
            )}
          </WhoTile>
        ))}
        {!isMany && everyone}
        {typed.trim() && shown.length === 0 && (
          <p className="text-muted-foreground py-3 text-sm">{t("No team by that name")}</p>
        )}
      </div>
    </>
  );
}

/** Who gets it: teams by their faces, everybody, or somebody by name. */
export function GiveWho({
  company,
  draft,
  label,
  onChange,
  targets,
}: {
  /** Whose people are looked up by name. Left out, only teams can be picked. */
  company?: string;
  draft: Pick<Draft, "everyone" | "groupIds" | "people">;
  /** Read aloud over them. */
  label?: string;
  onChange: (change: Partial<Draft>) => void;
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();

  if (!targets) {
    return (
      <div className="grid gap-2.5 sm:grid-cols-2">
        {PLACES.map((place) => (
          <Skeleton className="h-14 rounded-xl" key={place} />
        ))}
      </div>
    );
  }

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className={label ? "pb-2.5 text-sm font-medium" : "sr-only"}>
        {label ??
          t({
            description: "[for-whom] Label over the teams somebody gives a course to.",
            message: "Who",
          })}
      </legend>
      <Tiles draft={draft} onChange={onChange} targets={targets} />
      {draft.people.length > 0 && (
        <PickedPeople onChange={(people) => onChange({ people })} people={draft.people} />
      )}
      {company && (
        <FindSomebody
          company={company}
          onPick={(person) => onChange({ everyone: false, people: [...draft.people, person] })}
          picked={draft.people}
        />
      )}
    </fieldset>
  );
}

/** Whoever the sheet was opened for, which nobody picks again. */
export function GiveTo({
  from: { group, people },
  targets,
}: {
  from: GiveFrom;
  targets: GiveChoices["targets"] | null;
}) {
  const team = targets?.groups.find(({ id }) => id === group?.id);

  const faces =
    people?.map(({ id, name }) => ({ id, name })) ??
    team?.faces.map((person) => toFacePerson(person));

  return (
    <div className="flex items-center gap-3">
      {faces && faces.length > 0 && (
        <FaceStack
          count={people?.length ?? team?.people}
          isNamed
          most={FACES}
          people={faces}
          size={FACE_SIZE}
        />
      )}
      <span className="text-sm font-medium">
        {group?.name ?? (people?.length === 1 ? people[0]?.name : null)}
      </span>
    </div>
  );
}
