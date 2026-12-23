import { type PlaceFile } from "../place-schema";
import { BRAZIL } from "./br";
import { DEFAULT_PLACE } from "./default";
import { UNITED_STATES } from "./us";
import { TEXAS } from "./us-tx";

export const PLACE_FILES: readonly PlaceFile[] = [DEFAULT_PLACE, BRAZIL, UNITED_STATES, TEXAS];
