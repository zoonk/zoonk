"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { sayWhoIsOnListAction } from "@/lib/actions/required-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useFewFirst } from "./use-few-first";

type Stranger = { id: string; name: string };

/** Whoever on a list of past training isn't somebody here for sure. A press picks who they are. */
export function PastStrangers({
  children,
  company,
  listId,
  strangers,
}: {
  /** What else can be done about them. */
  children?: React.ReactNode;
  company: string;
  listId: string;
  strangers: readonly Stranger[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [asked, setAsked] = useState<Stranger | null>(null);
  const { button, shown } = useFewFirst(strangers);

  if (strangers.length === 0) {
    return null;
  }

  return (
    <PageSection className="bg-muted/70 rounded-xl p-5">
      <PageSectionTitle>
        {t({
          description:
            "Over names on a list of past training that nobody at the company has. A press on one picks which person of the company it is.",
          message: "{count, plural, one {Who is this?} other {Who are they?}}",
          values: { count: strangers.length },
        })}
      </PageSectionTitle>
      <ListGroup>
        {shown.map((stranger) => (
          <ListRowButton key={stranger.id} onClick={() => setAsked(stranger)}>
            <ListRowLeading>
              <PersonFace isNamed person={stranger} size={32} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{stranger.name}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
      {button}
      {children}
      {asked && (
        <PersonPicker
          busy={pending}
          company={company}
          onClose={() => setAsked(null)}
          onPick={({ id: personId }) =>
            change(
              () =>
                sayWhoIsOnListAction({
                  company,
                  input: { listId, personId, strangerId: asked.id },
                }),
              {
                onReady: () => setAsked(null),
                refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
              },
            )
          }
          title={t({
            description:
              "Title of a sheet that picks one person of the company. {name} is how a list of past training writes them.",
            message: "Who is {name}?",
            values: { name: asked.name },
          })}
        />
      )}
    </PageSection>
  );
}
