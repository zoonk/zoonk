import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeClassStages } from "./see-class-stages";
import { seeClassWriting } from "./see-class-writing";
import { seeShownWriting, seeWritingRoad } from "./see-writing-road";

export async function getClassWriting({ assignmentId }: { assignmentId: string }) {
  "use cache: private";

  return askSchool(seeClassWriting, { assignmentId });
}

export async function getClassStages({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeClassStages, { classId });
}

export async function getWritingRoad({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeWritingRoad, { personId });
}

export async function getShownWriting({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeShownWriting, { personId });
}
