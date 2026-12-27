"use client";

import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { usePaletteRequest } from "@zoonk/ui/hooks/use-palette-request";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useState } from "react";
import { type SchoolMenu } from "../app/school-navigation";

export type SearchSchool = Pick<
  MySchool,
  "hasLessons" | "id" | "keepsRecords" | "kind" | "name" | "timeZone"
>;

const dialog = createOnDemand(() => import("./search-dialog"));

/** The box over every page. Its script comes after the page's own, and what it knows once it's opened. */
export function SchoolSearch({ menu, school }: { menu: SchoolMenu; school: SearchSchool }) {
  const [requested, setRequested] = useState(false);
  const Dialog = dialog.useModule({ enabled: requested })?.default;

  usePaletteRequest({
    canOpen: () => true,
    isMounted: Boolean(Dialog),
    load: dialog.load,
    onRequest: () => setRequested(true),
  });

  return Dialog ? <Dialog key={school.id} menu={menu} school={school} /> : null;
}
