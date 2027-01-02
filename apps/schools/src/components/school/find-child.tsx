"use client";

import { FindStudent } from "@/components/people/find-student";
import { getPersonPartPath } from "@/lib/person-paths";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

/** An adult is added to a child, so the child comes first: their family asks the rest. */
export function FindChild({ onClose, schoolId }: { onClose: () => void; schoolId: string }) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(next) => !next && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Before adding a parent or another adult to a school: which student they answer for.",
              message: "Whose family are they in?",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <FindStudent
            getOpen={({ id }) => ({
              href: getPersonPartPath({ ask: "add", part: "family", personId: id }),
            })}
            schoolId={schoolId}
          />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
