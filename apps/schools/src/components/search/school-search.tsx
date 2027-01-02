"use client";

import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { createOnDemandPalette } from "@zoonk/ui/lib/on-demand-palette";
import { type SchoolMenu } from "../app/school-navigation";

export type SearchSchool = Pick<
  MySchool,
  "hasLessons" | "id" | "keepsRecords" | "kind" | "name" | "timeZone"
>;

const usePaletteDialog = createOnDemandPalette(() => import("./search-dialog"));

/** The box over every page. Its script comes after the page's own, and what it knows once it's opened. */
export function SchoolSearch({ menu, school }: { menu: SchoolMenu; school: SearchSchool }) {
  const Dialog = usePaletteDialog({ shouldPreload: () => true })?.default;

  return Dialog ? <Dialog key={school.id} menu={menu} school={school} /> : null;
}
