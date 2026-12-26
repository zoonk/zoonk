import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeBoardPhotos } from "./board-photos";

export async function getBoardPhotos({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeBoardPhotos, { classId });
}
