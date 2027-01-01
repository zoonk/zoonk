"use client";

import { FindStudent } from "@/components/people/find-student";
import { getPersonPartPath } from "@/lib/person-paths";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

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
          <DrawerContent className="pt-2">
            <FindStudent
              getOpen={({ id }) => ({ href: getPersonPartPath({ part: "records", personId: id }) })}
              schoolId={schoolId}
            />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
