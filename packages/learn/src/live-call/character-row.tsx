"use client";

import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { firstCharacter } from "@zoonk/ui/lib/first-character";
import { cn } from "@zoonk/ui/lib/utils";

export const CALL_MARK_CLASS =
  "grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4";

/**
 * Whoever has the turn gets a line just inside the mark's edge, with a gap before its fill. It is
 * drawn inside the mark's 32px, so the mark never grows past its column.
 */
export function callTurnClass(hasTurn: boolean) {
  return cn(
    "ring-[3.5px] inset-ring-[1.5px] transition-shadow duration-150 ring-inset motion-reduce:transition-none",
    hasTurn
      ? "inset-ring-foreground/25 contrast-more:inset-ring-foreground ring-background"
      : "ring-transparent inset-ring-transparent",
  );
}

export function CharacterAvatar({ name, talking }: { name: string; talking: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        CALL_MARK_CLASS,
        "bg-secondary text-secondary-foreground text-sm font-medium",
        callTurnClass(talking),
      )}
      data-slot="character-avatar"
    >
      {firstCharacter(name).toUpperCase()}
    </span>
  );
}

export function CharacterRow({
  icon,
  detail,
  place,
  name,
  talking = false,
}: {
  detail?: string;
  place?: string;
  icon?: React.ReactNode;
  name: string;
  talking?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3" data-slot="character-row">
      {icon ? (
        <span aria-hidden="true" className={cn(CALL_MARK_CLASS, "bg-secondary")}>
          {icon}
        </span>
      ) : (
        <CharacterAvatar name={name} talking={talking} />
      )}
      <p className="text-muted-foreground min-w-0 text-sm leading-snug">
        <span className="text-foreground font-medium">{name}</span>
        {detail && (
          <span className="block text-xs">
            <FactSegments facts={[detail, place !== detail && place]} />
          </span>
        )}
      </p>
    </div>
  );
}
