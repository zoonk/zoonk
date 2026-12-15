import { useExtracted } from "next-intl";

export function CourseReleaseLabel({
  release,
  title,
}: {
  release: { isPinned: boolean; name: string };
  title?: string;
}) {
  const t = useExtracted();

  if (release.isPinned && title === release.name) {
    return t("This version only");
  }

  return release.isPinned
    ? t("Stays on {release}", { release: release.name })
    : t("Written for {release}", { release: release.name });
}
