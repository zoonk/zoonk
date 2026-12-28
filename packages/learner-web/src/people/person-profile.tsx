import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PersonFollow } from "./person-follow";
import { PersonHeader } from "./person-header";
import { getPersonHref } from "./person-href";
import { PersonMenu } from "./person-menu";
import { listPersonTabs } from "./person-tab-list";
import { PersonTabs } from "./person-tabs";

/** The company they work at, once it's proved, or where the reader started. */
function getPersonBack({ isVisitor, now }: Pick<PublicPerson, "now"> & { isVisitor: boolean }): {
  href: string;
  label?: string;
} {
  if (now?.brand) {
    return { href: `/b/${now.brand.slug}/people`, label: now.brand.name };
  }

  return isVisitor ? { href: "/", label: "Zoonk" } : { href: "/today" };
}

/** Somebody else's page. It stays as a reader goes between its tabs. */
export function PersonProfile({
  children,
  isFollowing,
  person,
}: {
  children: React.ReactNode;
  /** Null for a visitor, who logs in first. */
  isFollowing: boolean | null;
  person: PublicPerson;
}) {
  const { name, username } = person;
  const isVisitor = isFollowing === null;

  return (
    <>
      <LearnPageBar back={getPersonBack({ isVisitor, now: person.now })} title={name}>
        <PersonFollow isFollowing={isFollowing} username={username} />
        <PersonMenu isVisitor={isVisitor} name={name} username={username} />
      </LearnPageBar>
      <Page className="gap-6">
        <PersonHeader person={person} />
        <PersonTabs home={getPersonHref(username)} name={name} tabs={listPersonTabs(person)} />
        {children}
      </Page>
    </>
  );
}
