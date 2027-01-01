const IN_MINUTE = 60;
const MOMENT = /^(?:(?<minutes>\d{1,3}):)?(?<seconds>\d{1,4})$/u;

/** `1:30`, as players write it, or plain seconds. */
export function readMoment(written: string): number | null {
  const { minutes, seconds } = MOMENT.exec(written.trim())?.groups ?? {};
  return seconds ? Number(minutes ?? 0) * IN_MINUTE + Number(seconds) : null;
}

export function formatMoment(seconds: number | null): string {
  return seconds === null
    ? ""
    : `${String(Math.floor(seconds / IN_MINUTE))}:${String(seconds % IN_MINUTE).padStart(2, "0")}`;
}
