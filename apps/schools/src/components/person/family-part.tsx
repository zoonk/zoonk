import { ContactRows } from "@/components/people/contact-rows";
import { PersonFamily } from "@/components/people/person-family";
import { StudentFamily } from "@/components/student/student-family";
import { StudentTalks } from "@/components/student/student-talks";
import { type ReadPerson } from "@/lib/read-person";
import { getContacts } from "@zoonk/core/schools/people/get-people";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";

/** Whoever keeps the school's people changes a family. A teacher reads who's in it, and what they wrote each other. */
export async function FamilyPart({
  ask,
  read: { areas, person },
}: {
  ask: string | undefined;
  read: ReadPerson;
}) {
  const t = await getExtracted();
  const { id: personId, name, student } = person;
  const isReached = student.hears === null || student.hears.length > 0;
  const talks = student.hears !== null && <StudentTalks personId={personId} />;

  if (areas.people !== "change") {
    return (
      <>
        <StudentFamily isReached={isReached} personId={personId} />
        {talks}
      </>
    );
  }

  const contacts = await getContacts({ personId });

  return contacts.status === "ready" ? (
    <>
      <PersonFamily
        adults={contacts.data.adults}
        canChange={areas.custody === "change"}
        canReach={areas.contacts === "change"}
        isReached={isReached}
        personId={personId}
        startsAdding={ask === "add" && areas.custody === "change"}
        studentName={name}
      />
      {contacts.data.own.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Home phone")}</PageSectionTitle>
          <ContactRows
            canChange={areas.contacts === "change"}
            contacts={contacts.data.own}
            personId={personId}
          />
        </PageSection>
      )}
      {talks}
    </>
  ) : null;
}
