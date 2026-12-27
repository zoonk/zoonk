import { firstCharacter } from "@zoonk/ui/lib/first-character";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";

type Person = { image?: string | null; name?: string | null };

/** "Ana Souza" is "AS"; a person with no name is "?". */
function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/u).filter(Boolean);

  const letters = [words.at(0), words.length > 1 ? words.at(-1) : undefined]
    .map((word) => firstCharacter(word ?? ""))
    .join("");

  return letters.toUpperCase() || "?";
}

/** A person's mark wherever they're listed or named: their photo, or their initials. */
export function PersonAvatar({
  className,
  size = "sm",
  person,
}: {
  className?: string;
  size?: "default" | "sm";
  person: Person | null | undefined;
}) {
  return (
    <Avatar aria-hidden="true" className={className} size={size}>
      {person?.image ? <AvatarImage alt="" src={person.image} /> : null}
      <AvatarFallback className="text-2xs font-medium group-data-[size=default]/avatar:text-xs">
        {initialsOf(person?.name)}
      </AvatarFallback>
    </Avatar>
  );
}
