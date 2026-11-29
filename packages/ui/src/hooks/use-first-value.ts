import { useState } from "react";

/** What the component drew with first, kept as later renders bring other values. */
export function useFirstValue<Value>(initial: Value | (() => Value)): Value {
  // oxlint-disable-next-line react/hook-use-state -- This is the one place a value fixed at mount is kept, so it never gets a setter.
  const [value] = useState(initial);
  return value;
}
