"use client";

import { useChange } from "@/components/use-change";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

/** Names a course or a lesson somebody starts themselves. */
export function NameSheet<Made>({
  make,
  toPath,
  ...sheet
}: Pick<React.ComponentProps<typeof EditTextDialog>, "onClose" | "saveLabel" | "title"> & {
  /** `requestId` makes the same press sent again, after a line that dropped, make no second one. */
  make: (named: { requestId: string; title: string }) => Promise<TeamsAnswer<Made>>;
  /** The page of what was made. */
  toPath: (made: Made) => string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { save } = useChange();
  const requestId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      {...sheet}
      label={t({
        description: "[item-name] A field: what a course is called.",
        id: "itemName",
        message: "Name",
      })}
      maxLength={MAX_TITLE}
      onSave={(title) =>
        save(() => make({ requestId, title }), {
          onReady: (made) => router.push(toPath(made)),
          refusals,
        })
      }
      value=""
    />
  );
}
