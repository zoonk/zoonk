"use client";

import { usePublish as usePublishWith } from "@zoonk/editor/changes/use-publish";
import { useChangeActions } from "./dashboard-context";

/** Puts a person's own edit live at once, and offers the way back. */
export function usePublish() {
  return usePublishWith(useChangeActions());
}
