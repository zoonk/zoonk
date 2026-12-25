import { toCompany } from "@/lib/site";
import { type AcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { getExtracted } from "next-intl/server";

function Academy({ site, title }: { site: LiveSite; title: string }) {
  return (
    <span className="flex items-center gap-[2cqw]">
      <CompanyMark className="size-[6cqw] text-[3cqw]" {...toCompany(site)} />
      <span className="text-[3.6cqw] font-medium wrap-anywhere">{title}</span>
    </span>
  );
}

/**
 * A sheet for a counter, a box or a wall: one course of the academy and the code that opens it. Its
 * sizes follow the sheet's width, so it prints as it looks. Paper is white in dark mode too.
 */
export async function Poster({
  course,
  site,
  title,
}: {
  course: AcademyCourse;
  site: LiveSite;
  /** What the academy is called. */
  title: string;
}) {
  const t = await getExtracted();

  return (
    <article className="@container aspect-210/297 w-full overflow-hidden rounded-sm bg-white text-neutral-950 shadow-lg print:h-dvh print:w-dvw print:rounded-none print:shadow-none">
      <div className="flex h-full flex-col">
        <CoursePicture
          className="min-h-0 w-full flex-1 rounded-none"
          color={site.color}
          imageUrl={course.imageUrl}
        />
        <div className="flex flex-col gap-[6cqw] p-[7cqw]">
          <h1 className="text-[8cqw] leading-[1.05] font-semibold tracking-tight text-balance wrap-anywhere">
            {course.title}
          </h1>
          <div className="flex items-center justify-between gap-[5cqw]">
            <div className="flex min-w-0 flex-col gap-[4cqw]">
              <span className="text-[4.2cqw] leading-snug text-neutral-600">
                {t({
                  description:
                    "Printed on a company's poster beside a QR code, under the title of a course.",
                  message: "Scan to learn",
                })}
              </span>
              <Academy site={site} title={title} />
            </div>
            <QrCode
              className="size-[26cqw] shrink-0"
              label={t("QR code")}
              url={`https://${site.canonicalHost}/courses/${course.slug}`}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
