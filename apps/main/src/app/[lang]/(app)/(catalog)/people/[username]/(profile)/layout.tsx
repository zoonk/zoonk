import { PersonNotFound } from "@/components/people/person-not-found";
import { getPersonUrl } from "@/lib/people/person-metadata";
import { followMovedPerson, readPerson } from "@/lib/people/read-person";
import { personJsonLd } from "@/lib/public/structured-data";
import { PersonProfile } from "@zoonk/learner-web/people/person-profile";
import { JsonLd } from "@zoonk/ui/components/json-ld";

type Props = LayoutProps<"/[lang]/people/[username]">;

/** Somebody's page as a visitor sees it, the same for everyone. */
export default async function PersonLayout({ children, params }: Props) {
  const { person } = await readPerson(params);

  if (!person) {
    await followMovedPerson(params);
    return <PersonNotFound />;
  }

  return (
    <PersonProfile isFollowing={null} person={person}>
      <JsonLd items={[personJsonLd({ person, url: getPersonUrl({ path: "", person }) })]} />
      {children}
    </PersonProfile>
  );
}
