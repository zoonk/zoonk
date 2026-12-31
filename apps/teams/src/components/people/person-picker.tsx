"use client";

import { findPeopleAction } from "@/lib/actions/company-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PeopleChecks } from "./people-checks";
import { PeopleInput } from "./people-input";
import { SearchFailed } from "./search-failed";
import { useFoundPeople } from "./use-found-people";

type Person = { id: string; name: string };

function FoundPeople({
  busy,
  onPick,
  people,
  picked,
  title,
}: Pick<React.ComponentProps<typeof PersonPicker>, "busy" | "onPick" | "picked" | "title"> & {
  /** Null while they're looked for. */
  people: readonly Person[] | null;
}) {
  const t = useExtracted();

  if (people?.length === 0) {
    return <p className="text-muted-foreground py-3 text-sm">{t("Nobody by that name")}</p>;
  }

  if (people && picked) {
    return (
      <PeopleChecks
        label={title}
        onChange={(ids) => {
          const pressed = people.find(({ id }) => ids.includes(id) !== picked.has(id));

          if (pressed) {
            onPick(pressed);
          }
        }}
        people={people}
        value={people.flatMap(({ id }) => (picked.has(id) ? [id] : []))}
      />
    );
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
            <PersonFace isNamed person={person} />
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
  picked,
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
  /** For several people: who's ticked. Picking one again unticks them, and the sheet stays until it's closed. */
  picked?: ReadonlySet<string>;
  title: string;
  /** Somebody already picked for something only another person can do. */
  withoutId?: string;
}) {
  const t = useExtracted();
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
            className="sm:-mx-bleed sm:px-bleed sm:h-80 sm:overflow-y-auto"
          >
            {failures > 0 ? (
              <SearchFailed failures={failures} onRetry={retry} />
            ) : (
              <FoundPeople
                busy={busy}
                onPick={onPick}
                picked={picked}
                title={title}
                people={people && people.filter(({ id }) => id !== withoutId)}
              />
            )}
          </div>
        </DrawerContent>
        {(later || picked) && (
          <DrawerFooter>
            {later ?? (
              <Button onClick={onClose} size="lg">
                {t({ description: "[button] Leaves a finished screen.", message: "Done" })}
              </Button>
            )}
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
