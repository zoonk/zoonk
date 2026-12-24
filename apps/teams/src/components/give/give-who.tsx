"use client";

import { Faces } from "@/components/app/faces";
import { Input } from "@zoonk/ui/components/input";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { searchByWords } from "@zoonk/utils/word-search";
import { Building2Icon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GiveChoices } from "./give-actions";
import { type Draft, type GiveFrom } from "./giving";

const FACES = 3;
/** More teams than these are found by typing, in a box of their own, so what comes after them stays near. */
const FEW_TEAMS = 10;

type Team = GiveChoices["targets"]["groups"][number];

function WhoRow({
  checked,
  children,
  disabled = false,
  end,
  icon: Icon,
  onChange,
}: {
  checked: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  end: React.ReactNode;
  icon: typeof UsersIcon;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "border-input has-focus-visible:ring-ring/50 relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-[3px]",
        checked && "border-foreground bg-muted ring-foreground ring-1 ring-inset",
        disabled && "cursor-default opacity-50",
      )}
    >
      <input
        checked={checked}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      <span className="min-w-0 flex-1 text-balance">{children}</span>
      {end}
    </label>
  );
}

/**
 * The teams to pick from. The ones already picked come first each time something else is typed, and never move at a
 * press, so what somebody just pressed stays where it was.
 */
function Teams({
  children,
  picked,
  teams,
}: {
  children: (team: Team) => React.ReactNode;
  picked: readonly string[];
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const [typed, setTyped] = useState({ first: picked, search: "" });
  const { first, search } = typed;

  if (teams.length <= FEW_TEAMS) {
    return teams.map((team) => children(team));
  }

  const others = teams.filter(({ id }) => !first.includes(id));

  const found = search.trim()
    ? searchByWords(others, { search, toText: ({ name }) => name })
    : others;

  return (
    <>
      <Input
        aria-label={t("Search teams")}
        onChange={(event) => setTyped({ first: picked, search: event.target.value })}
        // Enter gives what was picked, and somebody typing a name isn't done picking.
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
          }
        }}
        placeholder={t("Search teams")}
        type="search"
        value={search}
      />
      <div className="-m-1 flex max-h-64 flex-col gap-2 overflow-y-auto overscroll-contain p-1">
        {[...teams.filter(({ id }) => first.includes(id)), ...found].map((team) => children(team))}
        {found.length === 0 && (
          <p className="text-muted-foreground py-3 text-sm">{t("No team by that name")}</p>
        )}
      </div>
    </>
  );
}

/** Everybody, or teams. Whoever the sheet was opened for is already picked. */
export function GiveWho({
  draft,
  from: { group, people },
  label,
  onChange,
  targets,
}: {
  draft: Pick<Draft, "everyone" | "groupIds">;
  from: GiveFrom;
  /** Over the teams, when it isn't about whoever is there. */
  label?: string;
  onChange: (change: Partial<Draft>) => void;
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();

  if (people) {
    return (
      <div className="flex items-center gap-3">
        <Faces more={people.length - FACES} people={people.slice(0, FACES)} />
        {people.length === 1 && <span className="text-sm font-medium">{people[0]?.name}</span>}
      </div>
    );
  }

  if (!targets) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    );
  }

  const groups = group ? targets.groups.filter(({ id }) => id === group.id) : targets.groups;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2.5 text-sm font-medium">
        {label ??
          t({ description: "Label over the teams somebody gives a course to.", message: "Who" })}
      </legend>
      {!group && targets.everyone !== null && (
        <WhoRow
          checked={draft.everyone}
          end={
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {t("{count, number}", { count: targets.everyone })}
            </span>
          }
          icon={Building2Icon}
          onChange={(everyone) => onChange({ everyone, groupIds: [] })}
        >
          {t({
            description: "Picks every person at the company, to give them something.",
            message: "Everyone",
          })}
        </WhoRow>
      )}
      <Teams picked={draft.groupIds} teams={groups}>
        {({ faces, id, name, people: count }) => {
          const isPicked = Boolean(group) || (!draft.everyone && draft.groupIds.includes(id));

          return (
            <WhoRow
              checked={isPicked}
              end={<Faces more={count - faces.length} people={faces} size="sm" />}
              icon={UsersIcon}
              key={id}
              onChange={(checked) =>
                !group &&
                onChange({
                  everyone: false,
                  groupIds: checked
                    ? [...draft.groupIds, id]
                    : draft.groupIds.filter((other) => other !== id),
                })
              }
            >
              {name}
            </WhoRow>
          );
        }}
      </Teams>
    </fieldset>
  );
}
