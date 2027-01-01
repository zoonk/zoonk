"use client";

import { StudentNameField } from "@/components/people/student-name-field";
import { useFoundStudents } from "@/components/people/use-found-students";
import { getPersonPartPath } from "@/lib/person-paths";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** An adult is added to a child, so the child comes first: their family asks the rest. */
export function FindChild({ onClose, schoolId }: { onClose: () => void; schoolId: string }) {
  const t = useExtracted();
  const [query, setQuery] = useState("");
  const found = useFoundStudents({ query, schoolId });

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
        <DrawerContent className="flex min-h-72 flex-col gap-3 pt-2">
          <StudentNameField onChange={setQuery} value={query} />
          <ListGroup>
            {found.map(({ about, id, name }) => (
              <PictureRow
                art={<PersonFace isNamed person={{ id, name }} size="100cqw" />}
                key={id}
                open={{ href: getPersonPartPath({ ask: "add", part: "family", personId: id }) }}
                title={name}
              >
                {about}
              </PictureRow>
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
