"use client";

import { type FoundStudent } from "@/components/attention/talk-actions";
import { useFoundStudents } from "@/components/attention/use-found-students";
import { getPersonPartPath } from "@/lib/person-paths";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

function Found({ students }: { students: readonly FoundStudent[] }) {
  return (
    <ListGroup>
      {students.map(({ about, id, name }) => (
        <ListRowLink href={getPersonPartPath({ part: "records", personId: id })} key={id}>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{about}</ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

/** Somebody asked for a student's records: whose, and then the download on that student's own page. */
export function OneStudentRow({
  hasFamilies,
  schoolId,
}: {
  /** False at a university, whose students ask for their own. */
  hasFamilies: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const found = useFoundStudents({ query, schoolId });
  const title = t("One student’s records");

  return (
    <>
      <ListRowButton onClick={() => setIsOpen(true)}>
        <ListRowIcon>
          <UserIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          <ListRowDescription>
            {hasFamilies ? t("When the family asks.") : t("When the student asks.")}
          </ListRowDescription>
        </ListRowContent>
      </ListRowButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex min-h-72 flex-col gap-4 pt-2">
            <Input
              aria-label={t("Student’s name")}
              autoComplete="off"
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Student’s name")}
              type="search"
              value={query}
            />
            <Found students={found} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
