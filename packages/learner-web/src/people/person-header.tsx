import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { SocialLinks } from "@zoonk/ui/patterns/person-page/social-links";
import { ProfileLink } from "../profile/profile-facts";
import { PROFILE_MARK_CLASS, ProfileHeader } from "../profile/profile-header";
import { PersonBelt } from "./person-belt";
import { PersonHeadline } from "./person-headline";

export const PERSON_MARK_CLASS = cn(PROFILE_MARK_CLASS, "sm:size-24");

function isSamePage(one: string, other: string): boolean {
  return new URL(one).href === new URL(other).href;
}

/** Their own site leads the links: how to reach them is there. */
export function PersonHeader({ person }: { person: PublicPerson }) {
  const { addresses, belt, isVerified, line, name, now, photoUrl, place } = person;
  const { site } = addresses;
  const links = person.links.filter(({ url }) => !site || !isSamePage(url, site.url));

  return (
    <ProfileHeader
      facts={
        (place || belt || site || links.length > 0) && (
          <>
            {place && <span>{place}</span>}
            {belt && <PersonBelt belt={belt} />}
            {site && (
              <ProfileLink globe href={site.url}>
                {site.label}
              </ProfileLink>
            )}
            {links.length > 0 && <SocialLinks links={links.map(({ url }) => url)} />}
          </>
        )
      }
      headline={now && <PersonHeadline now={now} />}
      isVerified={isVerified}
      line={line}
      mark={<PersonPhoto className={PERSON_MARK_CLASS} name={name} photo={photoUrl} />}
      name={name}
    />
  );
}
