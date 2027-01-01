"use client";

import { useChange } from "@/components/use-change";
import { addSignedSheetAction } from "@/lib/actions/proof-actions";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PhotoField } from "./photo-field";
import { TaskRow } from "./task-row";

type Waiting = { id: string; name: string; workId: string };

function SheetRow({ company, person }: { company: string; person: Waiting }) {
  const t = useExtracted();
  const { change } = useChange();

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonFace isNamed person={person} size={32} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
      </ListRowContent>
      <PhotoField
        company={company}
        onChange={({ url }) =>
          change(
            () =>
              addSignedSheetAction({ company, input: { sheet: url, workIds: [person.workId] } }),
            {
              refusals: {
                notYourself: t({
                  description: "Whoever leads a team recorded their own training.",
                  message: "Somebody else has to record yours.",
                }),
              },
            },
          )
        }
        photo={null}
        size="sm"
        whose="company"
      >
        {t({
          description: "A button. Takes a photo of a certificate signed by hand.",
          message: "Photo of it signed",
        })}
      </PhotoField>
    </ListRow>
  );
}

/** On paper, as some laws want it: printed and signed by hand, then a photo of each comes back here. */
export function PaperRows({
  company,
  people,
  trainingId,
}: {
  company: string;
  people: readonly Waiting[];
  trainingId: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const count = t("{count, plural, one {# person} other {# people}}", { count: people.length });

  const title = t({
    description:
      "A row of what a company has to do, and the title of the sheet it opens: photos of certificates people signed by hand.",
    message: "Add the signed photos",
  });

  return (
    <>
      <TaskRow
        open={{ href: getCompanyPath(company, `/sheets/${trainingId}`) }}
        title={t({
          description:
            "A row of what a company has to do. Opens certificates to print and sign by hand.",
          message: "Print the certificates to sign",
        })}
        trailing={count}
      />
      <TaskRow open={{ onClick: () => setIsOpen(true) }} title={title} trailing={count} />
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">
            <ListGroup>
              {people.map((person) => (
                <SheetRow company={company} key={person.id} person={person} />
              ))}
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
