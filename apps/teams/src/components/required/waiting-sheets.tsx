"use client";

import { useChange } from "@/components/use-change";
import { addSignedSheetAction } from "@/lib/actions/proof-actions";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { PhotoField } from "./photo-field";
import { PrintSheets } from "./whats-left";

type Waiting = { id: string; name: string; workId: string };

function SheetRow({ company, person }: { company: string; person: Waiting }) {
  const t = useExtracted();
  const { change } = useChange();

  return (
    <ListRow className="items-center py-1.5">
      <ListRowLeading>
        <PersonAvatar person={person} size="default" />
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
        whose="company"
      >
        {t({
          description: "[button] Takes a photo of a certificate signed by hand.",
          message: "Photo of it signed",
        })}
      </PhotoField>
    </ListRow>
  );
}

/** Who's done but for a signature on paper: print it, have it signed, and add its photo. */
export function WaitingSheets({
  company,
  people,
  trainingId,
}: {
  company: string;
  people: readonly Waiting[];
  trainingId: string;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "Beside somebody who finished a training whose certificate is signed on paper, until its photo is there.",
            message: "Waiting for the signed sheet",
          })}
        </PageSectionTitle>
        <PrintSheets company={company} trainingId={trainingId} />
      </PageSectionHeader>
      <ListGroup>
        {people.map((person) => (
          <SheetRow company={company} key={person.id} person={person} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
