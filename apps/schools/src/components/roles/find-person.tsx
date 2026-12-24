"use client";

import { useRoleName } from "@/components/people/role-name";
import { findPeopleAction } from "@/lib/access-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

const PAUSE_MS = 200;
const SHOWN = 6;
const SHORTEST = 2;

type Kind = "staff" | "students";
type Found = Awaited<ReturnType<typeof findPeopleAction>>;

function useFound({ kind, query, schoolId }: { kind: Kind; query: string; schoolId: string }) {
  const [found, setFound] = useState<Found>([]);
  const isAsking = query.trim().length >= SHORTEST;

  useEffect(() => {
    if (!isAsking) {
      return;
    }

    const changed = new AbortController();

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => findPeopleAction(schoolId, kind, query));

      if (!changed.signal.aborted) {
        setFound(data ?? []);
      }
    }, PAUSE_MS);

    return () => {
      changed.abort();
      clearTimeout(timer);
    };
  }, [isAsking, kind, query, schoolId]);

  return isAsking ? found.slice(0, SHOWN) : [];
}

/** Someone the school knows, by any part of their name, or a new person by all of it. */
export function FindPerson({
  id,
  kind,
  onNew,
  onPick,
  schoolId,
}: {
  id: string;
  kind: Kind;
  /** Left out where only someone who's there will do. */
  onNew?: (name: string) => void;
  onPick: (person: { id: string; name: string }) => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const [query, setQuery] = useState("");
  const found = useFound({ kind, query, schoolId });
  const typed = query.trim();

  return (
    <div className="flex flex-col gap-1">
      <Input
        autoComplete="off"
        id={id}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t({
          description: "[profile-or-buddy-name] What a person, a class or a role is called.",
          message: "Name",
        })}
        value={query}
      />
      <ListGroup>
        {found.map((person) => (
          <ListRowButton chevron={false} key={person.id} onClick={() => onPick(person)}>
            <ListRowContent>
              <ListRowTitle>{person.name}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{person.about.map(nameRole).join(", ")}</ListRowTrailing>
          </ListRowButton>
        ))}
        {onNew && typed.length >= SHORTEST && (
          <ListRowButton chevron={false} onClick={() => onNew(typed)}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Add {name}", { name: typed })}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>
    </div>
  );
}
