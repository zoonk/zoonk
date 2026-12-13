"use client";

import { MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { useCallTimeLeft } from "../conversation/use-call-duration";

export function SpeakingPracticeRow({ href, seconds }: { href: string; seconds?: number }) {
  const time = useCallTimeLeft(seconds);
  const t = useExtracted();

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <MicIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Speaking")}</ListRowTitle>
        </ListRowContent>
        {time && <ListRowTrailing className="font-sans">{time}</ListRowTrailing>}
      </ListRowBody>
    </ListRowLink>
  );
}
