import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeAiSettings } from "../ai/ai-settings";
import { seeNoteSettings } from "../notes/note-settings";
import { seeHelperSettings } from "../safety/helper-settings";

export async function getAiSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeAiSettings, { schoolId });
}

export async function getHelperSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeHelperSettings, { schoolId });
}

export async function getNoteSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeNoteSettings, { schoolId });
}
