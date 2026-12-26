import { type SchoolCapability } from "../access/define-school-capability";
import { showOnBoard } from "./board";
import { openBoard } from "./board-code";
import { seeBoardLesson } from "./board-lesson";
import { saveRoom } from "./save-room";
import { seeRoom } from "./see-room";

/** Asking the whole room at once. */
export const ROOM_CAPABILITIES = [
  openBoard,
  saveRoom,
  seeBoardLesson,
  seeRoom,
  showOnBoard,
] as const satisfies readonly SchoolCapability[];
