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
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

type Person = { id: string; name: string };

const PAUSE_MS = 200;

function FoundPeople({
  busy,
  onPick,
  people,
}: {
  busy: boolean;
  onPick: (person: Person) => void;
  /** Null while they're looked for. */
  people: Person[] | null;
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
            <PersonAvatar person={person} size="default" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{person.name}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** A sheet to find one person of the company by name. */
export function PersonPicker({
  busy,
  children,
  company,
  find = findPeopleAction,
  onClose,
  onPick,
  title,
}: {
  busy: boolean;
  /** Something to settle first, such as which team. */
  children?: React.ReactNode;
  company: string;
  /** Whoever only writes courses finds people by name alone. */
  find?: (company: string, search: string) => Promise<Person[]>;
  onClose: () => void;
  onPick: (person: Person) => void;
  title: string;
}) {
  const t = useExtracted();
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);

  useEffect(() => {
    let isCurrent = true;

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => find(company, search));

      if (isCurrent) {
        setPeople(data ?? []);
      }
    }, PAUSE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [company, find, search]);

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
          <Input
            aria-label={t("Search people")}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Search people")}
            type="search"
            value={search}
          />
          <div aria-busy={people === null || busy} className="sm:h-80 sm:overflow-y-auto">
            <FoundPeople busy={busy} onPick={onPick} people={people} />
          </div>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
