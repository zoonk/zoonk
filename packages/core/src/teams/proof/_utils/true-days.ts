type Days = { doneOn: string | null; validUntil: string | null };

/** Without a day that hasn't come, which nobody took it on, or an end before its start, such as from a wrong year. */
export function keepTrueDays({ doneOn, validUntil }: Days, today: string): Days {
  return {
    doneOn: doneOn && doneOn <= today ? doneOn : null,
    validUntil: validUntil && (!doneOn || validUntil >= doneOn) ? validUntil : null,
  };
}
