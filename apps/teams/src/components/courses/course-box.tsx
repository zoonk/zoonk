import { BoxLink } from "@/components/app/box-link";
import { getCompanyPath } from "@/lib/company-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { useExtracted } from "next-intl";

/** Where whoever writes for a company says what its people need. */
export function CourseBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <BoxLink
      href={getCompanyPath(company, NEW_COURSE_PATH)}
      label={t({
        description:
          "Starts the sentence somebody finishes with what their team has to learn: “Our team needs to handle refunds”, “Our team needs better Excel”.",
        message: "Our team needs",
      })}
      placeholder={t({
        description:
          "The empty box's example on a company's New course page, after “Our team needs”.",
        message: "to handle refunds after 30 days the new way…",
      })}
    />
  );
}
