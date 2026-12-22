import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Downloads the course's lessons as a page the company keeps. */
export function ExportLessons({ courseId }: { courseId: string }) {
  const t = useExtracted();

  return (
    <a
      className={buttonVariants({ size: "bar", variant: "outline" })}
      download
      href={`/api/dashboard/courses/${courseId}`}
    >
      <DownloadIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "Downloads a course's lessons as a file.", message: "Export" })}
    </a>
  );
}
