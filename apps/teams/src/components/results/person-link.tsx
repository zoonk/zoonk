import { getPersonPath } from "@/lib/lead-paths";
import {
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";

/** Somebody in a list, whose row opens their page. */
export function PersonLink({
  children,
  company,
  person,
  under,
}: {
  /** At the end of the row. */
  children?: React.ReactNode;
  company: string;
  person: { id: string; name: string };
  under?: React.ReactNode;
}) {
  return (
    <ListRowLink href={getPersonPath(company, person.id)}>
      <ListRowLeading>
        <PersonAvatar person={person} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
        {under}
      </ListRowContent>
      {children}
    </ListRowLink>
  );
}
