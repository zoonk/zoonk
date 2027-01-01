import { type KeptDay } from "@zoonk/core/schools/day/get-kept-day";
import { loadPhoneRooms } from "./phone-rooms";
import { loadWaitingRolls } from "./waiting-rolls";
import { loadWaitingSheets } from "./waiting-sheets";

/** Reads all that whoever this day is of left unsent here. Reading it again adds nothing twice. */
export async function loadUnsent(day: KeptDay | null): Promise<void> {
  const personIds = day?.personIds ?? [];

  await loadWaitingRolls(personIds);
  await loadPhoneRooms(personIds);
  await loadWaitingSheets(personIds);
}
