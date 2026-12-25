import { changeSettings } from "../settings/change-settings";
import { withinSchool } from "./within-school";

type Settings = ReturnType<Parameters<typeof changeSettings>[1]["toNext"]>;

/** What a school decided, with whoever may decide it left out. What isn't named stays. */
export async function setSettings(schoolId: string, settings: Settings): Promise<void> {
  await withinSchool(schoolId, (db) => changeSettings(db, { schoolId, toNext: () => settings }));
}
