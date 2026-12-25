import { type Moved, type Place } from "./states-probe.mts";

export function at(top: number, overrides: Partial<Place> = {}): Place {
  return { height: 36, left: 16, top, width: 120, ...overrides };
}

export function change(
  label: string,
  before: Place,
  after: Place,
  overrides: Partial<Moved> = {},
): Moved {
  return {
    after,
    anchor: false,
    before,
    carried: false,
    drawn: false,
    holds: false,
    inside: false,
    isTarget: false,
    label,
    reworded: false,
    ...overrides,
  };
}
