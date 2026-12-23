"use client";

import { CHANGE_ACTIONS } from "@/lib/dashboard/editor-actions";
import { usePublish as usePublishWith } from "@zoonk/editor/changes/use-publish";

/** Puts a person's own edit live at once, and offers the way back. */
export function usePublish() {
  return usePublishWith(CHANGE_ACTIONS);
}
