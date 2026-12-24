import { getAiNoes } from "@zoonk/core/schools/families/get-family";
import { getClassChoices, getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { FamilyAsks } from "../data/family-asks";
import { ContactRows } from "./contact-rows";
import { PersonAi } from "./person-ai";
import { PersonClasses } from "./person-classes";
import { PersonFacts } from "./person-facts";
import { PersonFamily } from "./person-family";
import { SamePerson } from "./same-person";

/** What the office keeps of a student, each part only for whoever may change it. */
export async function OfficeParts({ person }: { person: SeenPerson }) {
  const { id, schoolId } = person;

  const [t, areas, classes, contacts, noes] = await Promise.all([
    getExtracted(),
    getMyAreas({ schoolId }),
    getClassChoices({ schoolId }),
    getContacts({ personId: id }),
    getAiNoes({ personId: id }),
  ]);

  if (areas.people !== "change") {
    return null;
  }

  return (
    <>
      <PersonClasses classes={classes.status === "ready" ? classes.data : []} person={person} />
      <PersonFacts isStudent person={person} />
      {person.keepsRecords && contacts.status === "ready" && (
        <PersonFamily
          adults={contacts.data.adults}
          canChange={areas.custody === "change"}
          personId={id}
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
      {person.keepsRecords && noes.status === "ready" && <PersonAi {...noes.data} personId={id} />}
      {areas.exports && person.keepsRecords && (
        <FamilyAsks
          hasLeft={
            person.enrollments.length > 0 &&
            person.enrollments.every(({ endsOn }) => endsOn !== null)
          }
          name={person.name}
          personId={id}
          schoolId={schoolId}
        />
      )}
      <SamePerson person={person} />
    </>
  );
}
