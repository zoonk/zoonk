"use client";

import { type SeenFamiliesWaiting } from "@zoonk/core/schools/today/see-families-waiting";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowPicture,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { KindPicture } from "../look/picture";
import { RemindButton } from "./remind-button";
import { useWhoAnswers } from "./use-who-answers";

/** Whose family wrote and to whom, never what: only the person they wrote to opens it. */
export function FamiliesWaiting({
  schoolId,
  seen: { today, waiting },
}: {
  schoolId: string;
  seen: SeenFamiliesWaiting;
}) {
  const t = useExtracted();
  const sayWho = useWhoAnswers();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Messages from families that nobody at school opened since yesterday.",
          message: "Nobody opened their message",
        })}
      </PageSectionTitle>
      <ListGroup>
        {waiting.map((one) => {
          const row = (
            <>
              <ListRowPicture>
                <KindPicture className="size-full" kind="message" />
              </ListRowPicture>
              <ListRowContent>
                <ListRowTitle>{one.children.join(", ")}</ListRowTitle>
                <ListRowDescription>{sayWho({ today, waiting: one })}</ListRowDescription>
              </ListRowContent>
            </>
          );

          return one.isMine ? (
            <ListRowLink href={`/messages/${one.id}`} key={one.id}>
              {row}
            </ListRowLink>
          ) : (
            <ListRow key={one.id}>
              {row}
              <RemindButton remind={{ ...one, schoolId, today }} />
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
