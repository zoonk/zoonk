import { type ListedPerson } from "@zoonk/core/brands/people/list-brand-people";
import {
  ListGroup,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

function PersonRow({ person, showLearning }: { person: ListedPerson; showLearning: boolean }) {
  const t = useExtracted();
  const email = person.email === person.name ? null : person.email;

  return (
    <ListRowLink href={`/dashboard/people/${person.id}`}>
      <ListRowLeading>
        <PersonAvatar person={person} />
      </ListRowLeading>
      <span className="grid min-w-0 flex-1 items-center gap-x-6 py-3 lg:grid-cols-[11rem_16rem_minmax(0,1fr)]">
        <span className={cn("truncate text-sm font-medium", !email && "lg:col-span-2")}>
          {person.name}
        </span>
        {email && <ListRowDescription className="truncate text-sm">{email}</ListRowDescription>}
        <span className="text-muted-foreground hidden truncate text-sm lg:block">
          {showLearning && person.learning && (person.learning.title ?? t("A personal plan"))}
        </span>
      </span>
      {person.lessons > 0 && (
        <ListRowTrailing>
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: person.lessons })}
        </ListRowTrailing>
      )}
    </ListRowLink>
  );
}

export function PeopleRows({
  people,
  showLearning = true,
}: {
  people: ListedPerson[];
  /** Off where the page already says what they all learn. */
  showLearning?: boolean;
}) {
  return (
    <ListGroup>
      {people.map((person) => (
        <PersonRow key={person.id} person={person} showLearning={showLearning} />
      ))}
    </ListGroup>
  );
}
