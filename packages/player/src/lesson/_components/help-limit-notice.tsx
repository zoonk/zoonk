"use client";

import {
  type HelpKind,
  type HelpLimit,
  HelpLimitNotice,
} from "@zoonk/learn/_components/help-limit-notice";
import { useLessonPlayerConfig } from "../lesson-player-context";

export function LessonHelpLimitNotice({
  actionSize,
  kind,
  limit,
}: {
  actionSize?: "lg" | "sm";
  kind?: HelpKind;
  limit: HelpLimit;
}) {
  const { linkComponent, routes } = useLessonPlayerConfig();

  return (
    <HelpLimitNotice
      actionSize={actionSize}
      kind={kind}
      limit={limit}
      linkComponent={linkComponent}
      routes={routes}
    />
  );
}
