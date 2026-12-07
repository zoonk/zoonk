"use client";

import {
  type ActivityStepContent,
  showsActivityData,
} from "@zoonk/core/library/activities/activity-templates";
import { DataNote } from "@zoonk/learn/_components/data-note";

export function ActivityDataNote({
  content,
}: {
  content: Pick<ActivityStepContent, "data" | "fields" | "template">;
}) {
  const { data } = content;

  if (!data || !showsActivityData(content)) {
    return null;
  }

  if ("isExample" in data) {
    return <DataNote source={null} />;
  }

  const { publisher, title, url, year } = data.source;
  const details = [publisher, year === undefined ? null : String(year)].filter(Boolean).join(", ");

  return <DataNote source={details ? `${title} (${details})` : title} url={url} />;
}
