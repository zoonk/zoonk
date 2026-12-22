import { type InstrumentId } from "@zoonk/core/library/instruments/play-contract";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MS_PER_HOUR } from "@zoonk/utils/date";

/** Strings hold through a day's practice, and drift by the next. */
const TUNED_FOR_MS = 12 * MS_PER_HOUR;

const tunedKey = (instrument: InstrumentId) => `zoonk:tuned:${instrument}`;

export function needsTuning(instrument: InstrumentId): boolean {
  return Date.now() - Number(deviceStorage.get(tunedKey(instrument)) ?? 0) > TUNED_FOR_MS;
}

export function keepTuned(instrument: InstrumentId): void {
  deviceStorage.set(tunedKey(instrument), String(Date.now()));
}
