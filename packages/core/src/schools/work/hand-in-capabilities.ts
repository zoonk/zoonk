import { type SchoolCapability } from "../access/define-school-capability";
import { addWorkFile, handIn, keepDraft, removeWorkFile, takeBackHandIn } from "./hand-in";
import { handInFor, seeWorkFile, seeWorkFolder } from "./hand-in-for";

/** Handing work in, by a student or for one. */
export const HAND_IN_CAPABILITIES = [
  addWorkFile,
  handIn,
  handInFor,
  keepDraft,
  removeWorkFile,
  seeWorkFile,
  seeWorkFolder,
  takeBackHandIn,
] as const satisfies readonly SchoolCapability[];
