"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";
import { TaskRow } from "./task-row";
import { isPerson, useAddWords } from "./use-add-words";

type OfPart = { company: string; part: Part; trainingId: string };

/** What the company didn't say yet, and can say while people take the course. */
export function PartToWrite({ row, ...ofPart }: OfPart & { row: PartRow }) {
  const addWords = useAddWords();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <TaskRow
        action={addWords(row)}
        open={{ onClick: () => setIsOpen(true) }}
        picture={isPerson(row) ? "speech bubble" : "scroll"}
        title={row.label}
      />
      {isOpen && <PartSheet onClose={() => setIsOpen(false)} row={row} {...ofPart} />}
    </>
  );
}

function SaidRow({ onEdit, row }: { onEdit: () => void; row: PartRow }) {
  const t = useExtracted();

  return (
    <ListRowButton chevron={false} onClick={onEdit}>
      <ListRowContent>
        <ListRowTitle>{row.label}</ListRowTitle>
        <ListRowDescription className="line-clamp-2">
          {row.said ??
            t({
              description: "Under something a company may say or leave out.",
              message: "If you have it",
            })}
        </ListRowDescription>
      </ListRowContent>
      <PencilIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </ListRowButton>
  );
}

/** Everything it says of its own, in one row that opens to be read again and changed. */
export function PartSaid({ rows, ...ofPart }: OfPart & { rows: readonly PartRow[] }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<PartRow | null>(null);

  const title = t({
    description:
      "Over what a company said about a law's course, such as its policy and who to tell.",
    message: "What people see from you",
  });

  return (
    <>
      <TaskRow
        action={title}
        isDone
        open={{ onClick: () => setIsOpen(true) }}
        picture="open book"
        title={title}
      />
      <Drawer onOpenChange={setIsOpen} open={isOpen && !editing}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">
            <ListGroup>
              {rows.map((row) => (
                <SaidRow key={row.id} onEdit={() => setEditing(row)} row={row} />
              ))}
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
      {editing && <PartSheet onClose={() => setEditing(null)} row={editing} {...ofPart} />}
    </>
  );
}
