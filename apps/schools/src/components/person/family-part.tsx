import { ContactRows } from "@/components/people/contact-rows";
import { getTalkPath } from "@/lib/family-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { type ReadPerson } from "@/lib/read-person";
import { getStudentPath } from "@/lib/school-paths";
import { getStudentFamily } from "@zoonk/core/schools/day/get-day";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { type ListedTalk } from "@zoonk/core/schools/messages/list-talks";
import { getContacts } from "@zoonk/core/schools/people/get-people";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { NobodyToWrite } from "../messages/nobody-to-write";
import { TalkList } from "../messages/talk-list";
import { AddAdultButton } from "../people/add-adult";
import { useRelationName } from "../people/role-name";
import { FamilyCards } from "./family-cards";
import { NoAdult } from "./no-adult";

type Adult = { href?: string; id: string; name: string; relation: string; says?: string };

function Cards({ adults }: { adults: readonly Adult[] }) {
  const nameRelation = useRelationName();

  return (
    <FamilyCards
      adults={adults.map(({ href, id, name, relation, says }) => ({
        href,
        id,
        line: [nameRelation(relation), says].filter(Boolean).join(" · "),
        name,
      }))}
    />
  );
}

/** What whoever is reading wrote with this student's family, the last one first. */
async function readOwnTalks(personId: string): Promise<ListedTalk[]> {
  const talks = await getTalks();

  return talks.status === "ready"
    ? talks.data.filter(({ childIds }) => childIds.includes(personId))
    : [];
}

const findTalk = (talks: readonly ListedTalk[], adultId: string) =>
  talks.find(({ audience, withId }) => !audience && withId === adultId);

/** What went to a whole class, or is with somebody who isn't on a card. */
async function OtherTalks({
  adultIds,
  talks,
}: {
  adultIds: readonly string[];
  talks: readonly ListedTalk[];
}) {
  const [t, mine] = await Promise.all([getExtracted(), getMySchools()]);

  const others = talks.filter(
    ({ audience, withId }) => audience || !withId || !adultIds.includes(withId),
  );

  return (
    others.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Messages")}</PageSectionTitle>
        <TalkList schools={mine?.schools ?? []} talks={others} />
      </PageSection>
    )
  );
}

/** A teacher reads who takes care of a student. An adult they wrote with opens what they said. */
async function FamilyToRead({ isReached, personId }: { isReached: boolean; personId: string }) {
  const [t, family, talks] = await Promise.all([
    getExtracted(),
    getStudentFamily({ personId }),
    readOwnTalks(personId),
  ]);

  const adults = family.status === "ready" ? family.data : [];

  if (adults.length === 0) {
    return <NoAdult />;
  }

  return (
    <>
      {!isReached && <NobodyToWrite canAdd={false} />}
      <Cards
        adults={adults.map(({ adultId, mayPickUp, name, relation }) => {
          const talk = findTalk(talks, adultId);

          return {
            href: talk && getTalkPath(talk.id),
            id: adultId,
            name: name.full,
            relation,
            says: mayPickUp ? t("can pick up") : undefined,
          };
        })}
      />
      <OtherTalks adultIds={adults.map(({ adultId }) => adultId)} talks={talks} />
    </>
  );
}

/** Whoever keeps the school's people opens each adult's own page, where their phones and messages are. */
export async function FamilyPart({ read: { areas, person } }: { read: ReadPerson }) {
  const { id: personId, name, student } = person;
  const isReached = student.hears === null || student.hears.length > 0;

  if (areas.people !== "change") {
    return <FamilyToRead isReached={isReached} personId={personId} />;
  }

  const [t, contacts, talks] = await Promise.all([
    getExtracted(),
    getContacts({ personId }),
    readOwnTalks(personId),
  ]);

  if (contacts.status !== "ready") {
    return null;
  }

  const { adults, own } = contacts.data;
  const mayChange = areas.custody === "change";
  const canReach = areas.contacts === "change";

  return (
    <>
      {adults.length === 0 && (
        <NoAdult
          action={
            mayChange && (
              <AddAdultButton hasContact={canReach} isMain name={name} personId={personId} />
            )
          }
        />
      )}
      {adults.length > 0 && !isReached && <NobodyToWrite canAdd />}
      {adults.length > 0 && (
        <Cards
          adults={adults.map(({ contacts: phones, id, name: adult, relation }) => ({
            href: getStudentPath(id),
            id,
            name: adult,
            relation,
            says: phones.find(({ isStopped }) => !isStopped)?.shown,
          }))}
        />
      )}
      {adults.length > 0 && mayChange && (
        <ListGroup>
          <ListRowLink href={getPersonPartPath({ part: "can", personId })}>
            <ListRowIcon>
              <LockIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("What each one can do")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
      {own.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Home phone")}</PageSectionTitle>
          <ContactRows canChange={canReach} contacts={own} personId={personId} />
        </PageSection>
      )}
      <OtherTalks adultIds={adults.map(({ id }) => id)} talks={talks} />
    </>
  );
}
