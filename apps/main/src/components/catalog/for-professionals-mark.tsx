import { BriefcaseIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/**
 * Two public courses can share a title: this tells the one written for people who work in its
 * field apart, in the catalog and on its page.
 */
export function ForProfessionalsMark() {
  const t = useExtracted();

  return (
    <span className="inline-flex items-center gap-1 align-middle font-sans">
      <BriefcaseIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {t({
        description:
          "Marks a course written for people who work in its field, such as doctors, beside another course with the same title for everyone.",
        message: "For professionals",
      })}
    </span>
  );
}
