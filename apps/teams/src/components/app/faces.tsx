import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { useFormatter } from "next-intl";

/** The people something is for, one over the next. Their names are read out, since nothing beside them says who. */
export function Faces({
  more = 0,
  people,
  size,
}: {
  /** How many aren't drawn. */
  more?: number;
  people: readonly { id: string; name: string }[];
  size?: "default" | "lg" | "sm";
}) {
  const format = useFormatter();

  return (
    <span className="flex shrink-0 items-center">
      {people.map((person) => (
        <PersonAvatar
          className={cn(
            "ring-background -ms-1 ring-2 first:ms-0",
            size === "lg" && "size-10",
            size === "sm" && "-ms-0.5",
          )}
          key={person.id}
          person={person}
          size={size === "sm" ? "sm" : "default"}
        />
      ))}
      {more > 0 && (
        <span className="text-muted-foreground ms-2 font-mono text-xs tabular-nums">
          {`+${format.number(more)}`}
        </span>
      )}
      <span className="sr-only">{people.map(({ name }) => name).join(", ")}</span>
    </span>
  );
}
