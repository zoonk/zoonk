"use client";

import { getCertificateUrl } from "@/lib/training/certificate-url";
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
import { ArrowUpRightIcon, AwardIcon } from "lucide-react";

/** Opens where anyone checks it, which is where it's printed too. */
export function CertificateRow({
  code,
  detail,
  minutes,
  title,
}: {
  code: string;
  detail?: string;
  minutes: number;
  title: string;
}) {
  const formatDuration = useFormatDuration();

  return (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={getCertificateUrl(code)}
      rel="noreferrer"
      target="_blank"
    >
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
      <ArrowUpRightIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </a>
  );
}
