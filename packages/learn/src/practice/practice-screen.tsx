"use client";

import { type PracticeView } from "@zoonk/core/view-models/practice/practice-contract";
import {
  GraduationCapIcon,
  HistoryIcon,
  MicIcon,
  NetworkIcon,
  NotebookPenIcon,
  TimerIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useEffect } from "react";
import { ListGroup, ListRowIconLink } from "../_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "../_components/page";
import { useFormatDuration } from "../_utils/time-format";
import { useLearnAnalytics } from "../learn-context";
import { usePageNames } from "../shell/use-page-names";

export type PracticeHrefs = {
  calls: string;
  exam: string;
  lessons: string;
  /** Null for a site without them. */
  mindMaps: string | null;
  mistakes: string;
  mock: string;
};

export function PracticeHeader() {
  const { practice } = usePageNames();

  return (
    <PageHeader>
      <PageHeaderContent>
        <PageTitle>{practice}</PageTitle>
      </PageHeaderContent>
    </PageHeader>
  );
}

/** What there is to go back over, a row each with how much it holds. */
export function PracticeScreen({
  hrefs,
  practice: { calls, exam, lessons, mindMaps, mistakes, mock },
}: {
  hrefs: PracticeHrefs;
  practice: PracticeView;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const formatDuration = useFormatDuration();
  const analytics = useLearnAnalytics();

  useEffect(() => {
    analytics.track({ name: "Practice Viewed" });
  }, [analytics]);

  const count = (held: { count: number } | null) =>
    held && held.count > 0 ? format.number(held.count) : null;

  return (
    <Page data-slot="practice" measure="column">
      <PracticeHeader />

      <ListGroup>
        <ListRowIconLink
          href={hrefs.mistakes}
          icon={<NotebookPenIcon />}
          title={t("Mistakes notebook")}
          trailing={count(mistakes)}
        />
        {mock && (
          <ListRowIconLink
            href={hrefs.mock}
            icon={<TimerIcon />}
            title={t("Mock exam")}
            trailing={formatDuration(mock.minutes)}
          />
        )}
        {exam && (
          <ListRowIconLink href={hrefs.exam} icon={<GraduationCapIcon />} title={t("Your exam")} />
        )}
        {calls && (
          <ListRowIconLink
            href={hrefs.calls}
            icon={<MicIcon />}
            title={t("Speaking")}
            trailing={count(calls)}
          />
        )}
        {lessons && (
          <ListRowIconLink
            href={hrefs.lessons}
            icon={<HistoryIcon />}
            title={t("Your lessons")}
            trailing={count(lessons)}
          />
        )}
        {hrefs.mindMaps && (
          <ListRowIconLink
            href={hrefs.mindMaps}
            icon={<NetworkIcon />}
            title={t("Mind maps")}
            trailing={count(mindMaps)}
          />
        )}
      </ListGroup>
    </Page>
  );
}
