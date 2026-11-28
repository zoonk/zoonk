"use client";

import { NOTICE_SOURCE } from "@zoonk/core/plans/plan-change-contract";
import { type TodayView } from "@zoonk/core/view-models/today/get-today-view";
import { FileClockIcon } from "lucide-react";

type Change = NonNullable<TodayView["planChange"]>;

export function getChangeMark(change: Change): React.ReactNode {
  return change.source === NOTICE_SOURCE ? <FileClockIcon /> : undefined;
}
