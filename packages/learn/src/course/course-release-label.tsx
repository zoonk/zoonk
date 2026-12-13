import { useExtracted } from "next-intl";

export function CourseReleaseLabel({ release }: { release: { isPinned: boolean; name: string } }) {
  const t = useExtracted();

  return release.isPinned
    ? t("Stays on {release}", { release: release.name })
    : t("Written for {release}", { release: release.name });
}
