import { type SchoolArea } from "../access/areas";
import { type SchoolSettings } from "../schools/school-settings";

/** What a school may do somewhere else, by the area each one's pages belong to. */
export const SCHOOL_TOOLS = {
  attendance: ["attendance"],
  marks: ["marks", "results"],
  messages: ["messages"],
} as const satisfies Record<string, readonly SchoolArea[]>;

export type SchoolTool = keyof typeof SCHOOL_TOOLS;

export function isToolOn({
  settings,
  tool,
}: {
  settings: Pick<SchoolSettings, "toolsOff">;
  tool: SchoolTool;
}): boolean {
  return !settings.toolsOff.includes(tool);
}

/** The areas a school turned off, which leave every menu while their records stay. */
export function listAreasOff(settings: Pick<SchoolSettings, "toolsOff">): readonly SchoolArea[] {
  return Object.entries(SCHOOL_TOOLS).flatMap(([tool, areas]) =>
    settings.toolsOff.includes(tool) ? [...areas] : [],
  );
}
