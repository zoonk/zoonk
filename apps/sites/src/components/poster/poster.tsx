import { toCompany } from "@/lib/site";
import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getCourseHref } from "@zoonk/learner-web/company/lesson-href";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { getExtracted } from "next-intl/server";

/** As wide as the sheet, and tall enough that the title and the code fill what's under it. */
const PICTURE_RATIO = 1.2;
const PICTURE_WIDTHS = { computer: 1200, phone: 1200 };

function PosterCompany({ site }: { site: LiveSite }) {
  return (
    <span className="flex items-center gap-[2cqw]">
      <CompanyMark className="size-[6cqw] text-[3cqw]" {...toCompany(site)} />
      <span className="text-[3.6cqw] font-medium wrap-anywhere">{site.name}</span>
    </span>
  );
}

/**
 * A sheet for a counter, a box or a wall: one lesson and the code that opens it. Its sizes follow
 * the sheet's width, so it prints as it looks. Paper is white in dark mode too.
 */
export async function Poster({ course, site }: { course: CompanyCourse; site: LiveSite }) {
  const t = await getExtracted();

  return (
    <article className="@container aspect-210/297 w-full overflow-hidden rounded-sm bg-white text-neutral-950 shadow-lg print:h-dvh print:w-dvw print:rounded-none print:shadow-none">
      <div className="flex h-full flex-col">
        {course.cover && (
          <StillPicture
            className="w-full rounded-none border-0 border-b border-neutral-200"
            isMain
            picture={course.cover}
            ratio={PICTURE_RATIO}
            widths={PICTURE_WIDTHS}
          />
        )}
        <div className="flex flex-1 flex-col justify-between gap-[6cqw] p-[7cqw]">
          <h1 className="text-[8cqw] leading-[1.05] font-semibold tracking-tight text-balance wrap-anywhere">
            {course.title}
          </h1>
          <div className="flex items-center justify-between gap-[5cqw]">
            <div className="flex min-w-0 flex-col gap-[4cqw]">
              <span className="text-[4.2cqw] leading-snug text-neutral-600">
                {t({
                  description:
                    "Printed on a company's poster beside a QR code, under the title of a lesson.",
                  message: "Scan to learn",
                })}
              </span>
              <PosterCompany site={site} />
            </div>
            <QrCode
              className="size-[26cqw] shrink-0"
              label={t("QR code")}
              url={`https://${site.canonicalHost}${getCourseHref({ course, home: "" })}`}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
