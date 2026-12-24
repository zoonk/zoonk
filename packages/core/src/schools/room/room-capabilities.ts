import { openBoard, showOnBoard } from "./board";
import { seeBoardLesson } from "./board-lesson";
import { saveRoom } from "./save-room";
import { seeRoom } from "./see-room";

/** Asking the whole room at once, and what its board shows. */
export const ROOM_CAPABILITIES = [openBoard, saveRoom, seeBoardLesson, seeRoom, showOnBoard];
