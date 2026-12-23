import { listBrandChanges } from "@zoonk/core/brands/changes/list-brand-changes";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { FilePenLineIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { readyOrMissing } from "../page/dashboard-answer";

/** What the team's AI tools proposed and nobody decided on. A single one opens at once. */
export async function WaitingRow() {
  const [t, { changes, next }] = await Promise.all([
    getExtracted(),
    listBrandChanges({ show: "waiting" }).then(readyOrMissing),
  ]);

  const [first, ...others] = changes;

  return first ? (
    <ListGroup>
      <ListRowLink
        href={others.length > 0 ? "/dashboard/changes" : `/dashboard/changes/${first.batchId}`}
      >
        <ListRowIcon>
          <FilePenLineIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Changes waiting")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{next ? `${changes.length}+` : changes.length}</ListRowTrailing>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
