"use client";

import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { RowOutside } from "@zoonk/ui/components/row-chevron";
import { AwardIcon } from "lucide-react";

/** Opens where anyone checks it, which is where it's printed too. */
export function CertificateRow({
  detail,
  href,
  minutes,
  title,
}: {
  detail?: string;
  /** From the server, which alone knows where the main app is. */
  href: string;
  minutes: number;
  title: string;
}) {
  const formatDuration = useFormatDuration();

  return (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={href} rel="noreferrer" target="_blank">
      <ListRowIcon>
        <AwardIcon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
          {detail && <ListRowDescription>{detail}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing>{formatDuration(minutes)}</ListRowTrailing>
      </ListRowBody>
      <RowOutside />
    </a>
  );
}
