"use client";

import { useRoleName } from "@/components/people/role-name";
import { findPeopleAction } from "@/lib/access-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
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

/** Someone the school knows, by any part of their name. */
export function FindPerson({
  id,
  kind,
  onPick,
  onType,
  query,
  schoolId,
}: {
  id: string;
  kind: Kind;
  onPick: (person: { id: string; name: string }) => void;
  onType: (query: string) => void;
  query: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const found = useFound({ kind, query, schoolId });

  return (
    <div className="flex flex-col gap-1">
      <Input
        autoComplete="off"
        id={id}
        onChange={(event) => onType(event.target.value)}
        placeholder={t({
          description: "[profile-or-buddy-name] What a person, a class or a role is called.",
          message: "Name",
        })}
        value={query}
      />
      {found.length > 0 && (
        <ListGroup>
          {found.map((person) => (
            <ListRowButton chevron={false} key={person.id} onClick={() => onPick(person)}>
              <ListRowContent>
                <ListRowTitle>{person.name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{person.about.map(nameRole).join(", ")}</ListRowTrailing>
            </ListRowButton>
          ))}
        </ListGroup>
      )}
    </div>
  );
}
