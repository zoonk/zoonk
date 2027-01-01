import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { PROFILE_CARD_LINK_CLASS, PROFILE_CARD_TITLE_CLASS } from "../company/course-card";
import { Link } from "../i18n/navigation";
import { VerifiedMark } from "../profile/verified-mark";
import { getPersonHref } from "./person-href";

export const PEOPLE_GRID_CLASS = "grid items-center gap-x-10 gap-y-7 sm:grid-cols-2 xl:grid-cols-3";

/** Somebody wherever they're listed. `line` is what they do, or what's new on their page. */
export function PersonCard({
  end,
  line,
  onClick,
  person: { isVerified, name, photoUrl, username },
}: {
  end?: React.ReactNode;
  line: string | null;
  onClick?: () => void;
  person: Pick<PersonSummary, "isVerified" | "name" | "photoUrl" | "username">;
}) {
  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, "items-center gap-4")}
      href={getPersonHref(username)}
      onClick={onClick}
    >
      <PersonPhoto className="size-12" name={name} photo={photoUrl} />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={PROFILE_CARD_TITLE_CLASS}>{name}</span>
          {isVerified && <VerifiedMark className="size-4" />}
          {end}
        </span>
        {line && (
          <span className="text-muted-foreground text-compact line-clamp-2 text-pretty">
            {line}
          </span>
        )}
      </span>
    </Link>
  );
}
