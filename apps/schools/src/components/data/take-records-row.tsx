"use client";

import { askToTakeAction } from "@/lib/settings-actions";
import { useChange } from "@/lib/use-change";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { DownloadIcon } from "lucide-react";

/** Asks who they are first, since a download that already began can't. */
export function TakeRecordsRow({
  children,
  title,
  whose,
}: {
  /** What's in it, when the title doesn't say. */
  children?: string;
  title: string;
  whose: Parameters<typeof askToTakeAction>[0];
}) {
  const { change, pending } = useChange();
  const pathname = usePathname();

  function take() {
    change(() => askToTakeAction(whose), {
      onDone: () => {
        const about = "personId" in whose ? { person: whose.personId } : { school: whose.schoolId };
        // The same language as the page they're on.
        const [before = ""] = globalThis.location.pathname.split(pathname);
        const query = new URLSearchParams(Object.entries(about).map(([key, id]) => [key, String(id)]));
        globalThis.location.assign(`${before}/settings/data/download?${query.toString()}`);
      },
    });
  }

  return (
    <ListRowButton aria-busy={pending || undefined} chevron={false} disabled={pending} onClick={take}>
      <ListRowIcon>
        <DownloadIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {children && <ListRowDescription>{children}</ListRowDescription>}
      </ListRowContent>
    </ListRowButton>
  );
}
