"use client";

import { findPeopleAction } from "@/lib/actions/company-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PeopleInput } from "./people-input";
import { SearchFailed } from "./search-failed";
import { useFoundPeople } from "./use-found-people";

type Person = { id: string; name: string };

function FoundPeople({
  busy,
  onPick,
  people,
}: {
  busy: boolean;
  onPick: (person: Person) => void;
  /** Null while they're looked for. */
  people: readonly Person[] | null;
}) {
  const t = useExtracted();

  if (people?.length === 0) {
    return <p className="text-muted-foreground py-3 text-sm">{t("Nobody by that name")}</p>;
  }

  return (
    <ListGroup>
      {(people ?? []).map((person) => (
        <ListRowButton
          chevron={false}
          disabled={busy}
          key={person.id}
          onClick={() => onPick(person)}
        >
          <ListRowLeading>
            <PersonAvatar person={person} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{person.name}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

export function PersonPicker({
  busy,
  children,
  company,
  find = findPeopleAction,
  later,
  onClose,
  onPick,
  title,
  withoutId,
}: {
  busy: boolean;
  children?: React.ReactNode;
  company: string;
  /** Whoever only writes courses finds people by name alone. */
  find?: (company: string, search: string) => Promise<Person[] | null>;
  /** A button that leaves the choice for another day. */
  later?: React.ReactNode;
  onClose: () => void;
  onPick: (person: Person) => void;
  title: string;
  /** Somebody already picked for something only another person can do. */
  withoutId?: string;
}) {
  const [search, setSearch] = useState("");

  const { failures, people, retry } = useFoundPeople({
    find: (words) => find(company, words),
    search,
  });

  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open
    >
      <DrawerPopup className="h-[80dvh] sm:h-auto">
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2">
          {children}
          <PeopleInput onSearch={setSearch} value={search} />
          <div
            aria-busy={(people === null && failures === 0) || busy}
            className="sm:h-80 sm:overflow-y-auto"
          >
            {failures > 0 ? (
              <SearchFailed failures={failures} onRetry={retry} />
            ) : (
              <FoundPeople
                busy={busy}
                onPick={onPick}
                people={people && people.filter(({ id }) => id !== withoutId)}
              />
            )}
          </div>
        </DrawerContent>
        {later && <DrawerFooter>{later}</DrawerFooter>}
      </DrawerPopup>
    </Drawer>
  );
}
