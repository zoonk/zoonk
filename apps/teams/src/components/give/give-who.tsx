"use client";

import { Faces } from "@/components/app/faces";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { Building2Icon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type GiveChoices } from "./give-actions";
import { type Draft, type GiveFrom } from "./giving";

const FACES = 3;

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
        "border-input has-focus-visible:ring-ring/50 flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-[3px]",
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
      {groups.map(({ faces, id, name, people: count }) => {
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
      })}
    </fieldset>
  );
}
