import { type PlaceFile } from "../place-file-schema";
import { BRAZIL } from "./br";
import { DEFAULT_PLACE } from "./default";
import { ENGLAND } from "./gb-eng";
import { UNITED_STATES } from "./us";
import { TEXAS } from "./us-tx";

export const PLACE_FILES: readonly PlaceFile[] = [
  DEFAULT_PLACE,
  BRAZIL,
  ENGLAND,
  UNITED_STATES,
  TEXAS,
];
