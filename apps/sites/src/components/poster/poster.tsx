import { getSiteLook, toCompany } from "@/lib/site";
import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getCourseHref } from "@zoonk/learner-web/company/lesson-href";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { toPaperLook } from "@zoonk/ui/lib/company-look";
import { cn } from "@zoonk/ui/lib/utils";
import { LookSample } from "@zoonk/ui/patterns/company-page/look-sample";
import { getExtracted } from "next-intl/server";

const PHOTO_WIDTH = 256;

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
 * the sheet's width, so it prints as it looks, colors included: a browser leaves them out unless
 * it's asked. Paper is white in dark mode too.
 */
export async function Poster({ course, site }: { course: CompanyCourse; site: LiveSite }) {
  const [t, look] = await Promise.all([getExtracted(), getSiteLook(site)]);

  return (
    <LookSample
      className={cn(
        "@container aspect-210/297 w-full overflow-hidden rounded-sm bg-white shadow-lg [print-color-adjust:exact] print:h-dvh print:w-dvw print:rounded-none print:shadow-none",
        !look && "text-neutral-950",
      )}
      look={look && toPaperLook(look)}
      role="article"
    >
      <div className="flex h-full flex-col justify-between gap-[6cqw] p-[7cqw]">
        <div className="flex flex-col gap-[6cqw]">
          <LessonCoverPicture
            className={course.cover.picture ? "size-[22cqw]" : "ms-[-1cqw] size-[13cqw]"}
            cover={course.cover}
            width={PHOTO_WIDTH}
          />
          <h1 className="company-title text-[10cqw]/[1.05] text-balance wrap-anywhere">
            {course.title}
          </h1>
        </div>
        <div className="flex items-center justify-between gap-[5cqw]">
          <div className="flex min-w-0 flex-col gap-[4cqw]">
            <span className="text-[4.2cqw] leading-snug opacity-70">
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
    </LookSample>
  );
}
