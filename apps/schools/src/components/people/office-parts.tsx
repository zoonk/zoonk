import { getAiNoes } from "@zoonk/core/schools/families/get-family";
import { getClassChoices, getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { FamilyAsks } from "../data/family-asks";
import { RecordsPlace } from "../data/records-place";
import { ContactRows } from "./contact-rows";
import { PersonAi } from "./person-ai";
import { PersonClasses } from "./person-classes";
import { PersonFacts } from "./person-facts";
import { PersonFamily } from "./person-family";
import { SamePerson } from "./same-person";

/** What the office keeps of a student, each part only for whoever may change it. */
export async function OfficeParts({
  areas,
  isReached,
  person,
}: {
  areas: SchoolAreas;
  /** Somebody in the family gets what the school writes. */
  isReached: boolean;
  person: SeenPerson;
}) {
  const { id, schoolId } = person;

  const [t, classes, contacts, noes] = await Promise.all([
    getExtracted(),
    getClassChoices({ schoolId }),
    getContacts({ personId: id }),
    person.keepsRecords && person.hasFamilies ? getAiNoes({ personId: id }) : null,
  ]);

  return (
    <>
      {person.keepsRecords && person.hasFamilies && contacts.status === "ready" && (
        <PersonFamily
          adults={contacts.data.adults}
          canChange={areas.custody === "change"}
          canReach={areas.contacts === "change"}
          isReached={isReached}
          personId={id}
          studentName={person.name}
        />
      )}
      {contacts.status === "ready" && contacts.data.own.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Home phone")}</PageSectionTitle>
          <ContactRows
            canChange={areas.contacts === "change"}
            contacts={contacts.data.own}
            personId={id}
          />
        </PageSection>
      )}
      <PersonClasses classes={classes.status === "ready" ? classes.data : []} person={person} />
      <PersonFacts
        canChangeReach={areas.contacts === "change" && person.keepsRecords}
        emails={contacts.status === "ready" ? contacts.data.studentEmails : []}
        homeAddress={contacts.status === "ready" ? contacts.data.homeAddress : null}
        isStudent
        person={person}
      />
      {noes?.status === "ready" && <PersonAi {...noes.data} personId={id} />}
      {areas.exports && person.keepsRecords && (
        <RecordsPlace>
          <FamilyAsks
            hasFamily={person.hasFamilies}
            hasLeft={person.hasLeft}
            name={person.name}
            personId={id}
            schoolId={schoolId}
          />
        </RecordsPlace>
      )}
      <SamePerson person={person} />
    </>
  );
}
