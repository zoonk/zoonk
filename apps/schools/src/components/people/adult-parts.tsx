import { getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { getExtracted } from "next-intl/server";
import { ContactRows } from "./contact-rows";
import { PersonFacts } from "./person-facts";
import { useRelationName, useRoleName } from "./role-name";

function Children({ people }: { people: SeenPerson["children"] }) {
  const toRelation = useRelationName();

  return (
    <ListGroup>
      {people.map(({ id, name, relation }) => (
        <ListRowLink href={`/people/${id}`} key={id}>
          <ListRowLeading>
            <PersonAvatar person={{ name }} size="default" />
          </ListRowLeading>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{name}</ListRowTitle>
            <ListRowDescription>{toRelation(relation)}</ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

function Roles({ roles }: { roles: SeenPerson["roles"] }) {
  const toRole = useRoleName();

  return (
    <ListGroup>
      {roles.map(({ className, id, role }) => (
        <ListRow key={id}>
          <ListRowContent>
            <ListRowTitle>{toRole(role)}</ListRowTitle>
          </ListRowContent>
          {className && <ListRowTrailing>{className}</ListRowTrailing>}
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** A parent, someone who works here, or both: one person has one page. */
export async function AdultParts({ person }: { person: SeenPerson }) {
  const { children, id, roles, schoolId } = person;

  const [t, areas, contacts] = await Promise.all([
    getExtracted(),
    getMyAreas({ schoolId }),
    getContacts({ personId: id }),
  ]);

  return (
    <>
      {roles.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "Over someone's jobs at a school.", message: "Works here as" })}
          </PageSectionTitle>
          <Roles roles={roles} />
        </PageSection>
      )}
      {children.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Takes care of")}</PageSectionTitle>
          <Children people={children} />
        </PageSection>
      )}
      {(person.keepsRecords || roles.length > 0) && contacts.status === "ready" && (
        <PageSection>
          <PageSectionTitle>{t("How to reach them")}</PageSectionTitle>
          <ContactRows
            canChange={areas.contacts === "change"}
            contacts={contacts.data.own}
            personId={id}
          />
        </PageSection>
      )}
      {areas.people === "change" && <PersonFacts isStudent={false} person={person} />}
    </>
  );
}
