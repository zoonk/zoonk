import { initialsOf } from "@zoonk/ui/lib/person-initials";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";

type Person = { image?: string | null; name?: string | null };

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
