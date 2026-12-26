"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** When an invitation leaves or left, with a press for now beside one that waits. */
export function InvitationRow({
  busy = false,
  onSend,
  title,
}: {
  busy?: boolean;
  onSend?: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <ListGroup variant="panel">
      <ListRow className="items-center">
        <ListRowIcon>
          <MailIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
        </ListRowContent>
        {onSend && (
          <ListRowTrailing>
            <Button busy={busy} onClick={onSend} size="sm" variant="outline">
              {t({
                description:
                  "A button beside when invitations leave, such as “Monday at 9:00 AM”: they leave at once instead.",
                message: "Send now",
              })}
            </Button>
          </ListRowTrailing>
        )}
      </ListRow>
    </ListGroup>
  );
}
