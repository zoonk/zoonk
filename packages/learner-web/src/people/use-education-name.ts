import { useExtracted } from "next-intl";

export function useEducationName(): string {
  const t = useExtracted();

  return t({
    description: "On somebody's page, over the schools and courses, under their jobs.",
    message: "Education",
  });
}
