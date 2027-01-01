"use client";

import { closeJoinAskAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type WhoAsked } from "@zoonk/core/schools/invitations/get-join-asks";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { InviteWhoAsked, type JobChoice } from "./invite-who-asked";

/** Whoever says they work here. Whoever runs the school knows if they do, and we don't. */
export function AskedToJoin({
  askedId,
  asks,
  choices,
  jobs,
  schoolId,
}: {
  /** Whose invitation opens with the page. */
  askedId: string | undefined;
  asks: readonly WhoAsked[];
  choices: readonly TeachingChoice[];
  jobs: readonly JobChoice[];
  schoolId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [openId, setOpenId] = useState(askedId);
  const opened = asks.find(({ id }) => id === openId);

  const turnDown = ({ id: askId, name }: WhoAsked) =>
    change(() => closeJoinAskAction({ askId, isClosed: true, schoolId }), {
      onDone: () =>
        showSuccessToast(
          t({
            description: "Somebody who asked to join a school was turned down.",
            message: "{name} is off the list",
            values: { name },
          }),
          {
            label: t("Undo"),
            onClick: () => change(() => closeJoinAskAction({ askId, isClosed: false, schoolId })),
          },
        ),
    });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "People who say they work at this school.", message: "Asked to join" })}
      </PageSectionTitle>
      <ListGroup>
        {asks.map((ask) => (
          <ListRow className="flex-wrap items-center gap-y-0 pb-3 sm:pb-0" key={ask.id}>
            <PersonFace isNamed person={{ id: ask.id, name: ask.name }} />
            <ListRowContent className="basis-52 py-2.5">
              <ListRowTitle>{ask.name}</ListRowTitle>
              <ListRowDescription className="wrap-anywhere">{ask.email}</ListRowDescription>
            </ListRowContent>
            <span className="flex gap-2">
              <Button
                className="max-sm:-ms-3"
                disabled={pending}
                onClick={() => turnDown(ask)}
                type="button"
                variant="ghost"
              >
                {t({
                  description: "[button] About somebody who says they work at this school.",
                  message: "Doesn’t work here",
                })}
              </Button>
              <Button
                aria-haspopup="dialog"
                aria-label={t("Invite {name}", { name: ask.name })}
                onClick={() => setOpenId(ask.id)}
                type="button"
                variant="outline"
              >
                {t({ description: "Emails an invitation to one person.", message: "Invite" })}
              </Button>
            </span>
          </ListRow>
        ))}
      </ListGroup>
      {opened && (
        <InviteWhoAsked
          ask={opened}
          choices={choices}
          jobs={jobs}
          key={opened.id}
          onClose={() => setOpenId(undefined)}
          schoolId={schoolId}
        />
      )}
    </PageSection>
  );
}
