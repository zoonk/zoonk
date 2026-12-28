import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { SocialLinks } from "@zoonk/ui/patterns/person-page/social-links";
import { PROFILE_MARK_CLASS, ProfileHeader } from "../profile/profile-header";
import { PersonBelt } from "./person-belt";
import { PersonHeadline } from "./person-headline";

export const PERSON_MARK_CLASS = cn(PROFILE_MARK_CLASS, "sm:size-24");

export function PersonHeader({ person }: { person: PublicPerson }) {
  const { belt, line, links, name, now, photoUrl, place } = person;

  return (
    <ProfileHeader
      facts={
        (place || belt || links.length > 0) && (
          <>
            {place && <span>{place}</span>}
            {belt && <PersonBelt belt={belt} />}
            {links.length > 0 && <SocialLinks links={links.map(({ url }) => url)} />}
          </>
        )
      }
      headline={now && <PersonHeadline now={now} />}
      line={line}
      mark={<PersonPhoto className={PERSON_MARK_CLASS} name={name} photo={photoUrl} />}
      name={name}
    />
  );
}
