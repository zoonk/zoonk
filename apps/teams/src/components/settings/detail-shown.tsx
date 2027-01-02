"use client";

import { useFocusDetailThatReplaced } from "@zoonk/learner-web/components/list-detail-split";
import { usePathname } from "next/navigation";

/** In each page of Settings, once it has loaded: a press inside one hands the focus to the next. */
export function DetailShown() {
  useFocusDetailThatReplaced(usePathname());
  return null;
}
