import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeAiSettings } from "../ai/ai-settings";
import { seeHelperSettings } from "../safety/helper-settings";

export async function getAiSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeAiSettings, { schoolId });
}

export async function getHelperSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeHelperSettings, { schoolId });
}
