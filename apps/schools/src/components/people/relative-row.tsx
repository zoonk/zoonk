import {
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";

/** Someone of a person's family, which leads to their own page. */
export function RelativeRow({ detail, id, name }: { detail: string; id: string; name: string }) {
  return (
    <ListRowLink href={`/people/${id}`}>
      <ListRowLeading>
        <PersonAvatar person={{ name }} size="default" />
      </ListRowLeading>
      <ListRowContent className="py-2.5">
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>{detail}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}
