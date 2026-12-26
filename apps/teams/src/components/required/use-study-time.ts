import { useExtracted } from "next-intl";

const MINUTES_PER_HOUR = 60;

export function useStudyTime(): (minutes: number) => string {
  const t = useExtracted();

  return (minutes) => {
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    const rest = minutes % MINUTES_PER_HOUR;

    return [
      hours > 0 &&
        t({
          description: "Hours of a training, on a certificate.",
          message: "{hours} h",
          values: { hours: String(hours) },
        }),
      (rest > 0 || hours === 0) &&
        t({
          description: "Minutes of a training, on a certificate.",
          message: "{minutes} min",
          values: { minutes: String(rest) },
        }),
    ]
      .filter(Boolean)
      .join(" ");
  };
}
