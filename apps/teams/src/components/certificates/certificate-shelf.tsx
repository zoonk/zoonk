import { getCertificatePath } from "@/lib/required-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useRecordDay } from "../required/record-words";

type Company = { color: string | null; logo: string | null; name: string };

type Shown = {
  /** Null for one from somewhere else, which has no page of ours. */
  code: string | null;
  doneOn: string;
  id: string;
  isWaiting: boolean;
  picture: LessonIcon | null;
  title: string;
  validUntil: string | null;
};

const SEAL_SIZE = 96;

/** The paper itself, small: whose it is, who earned it, and the course's own picture for a seal. */
function Paper({
  company,
  name,
  picture,
}: {
  company?: Company;
  name: string;
  picture: LessonIcon;
}) {
  return (
    <span aria-hidden="true" className="@container absolute inset-0 grid place-items-center">
      <span className="bg-background relative flex h-[76%] w-[82%] flex-col justify-between rounded-sm p-[7cqw] shadow-sm dark:ring-1 dark:ring-white/10">
        {company ? <CompanyMark className="size-[11cqw]" {...company} /> : <span />}
        <span className="flex flex-col gap-[2.5cqw]">
          <span className="line-clamp-2 max-w-[70%] text-[7.5cqw] leading-tight font-semibold tracking-tight">
            {name}
          </span>
          <span className="bg-surface-3 h-px w-[45%]" />
        </span>
        <span className="absolute inset-e-[5cqw] bottom-[5cqw] size-[27cqw] rotate-6">
          <LessonPicture className="size-full" picture={picture} size={SEAL_SIZE} />
        </span>
      </span>
    </span>
  );
}

function useStanding() {
  const t = useExtracted();
  const day = useRecordDay();

  return ({ isWaiting, validUntil }: Shown) => {
    if (isWaiting) {
      return t({
        description:
          "Under a certificate somebody sent: whoever runs training hasn't looked at it yet.",
        message: "Your company is checking it",
      });
    }

    return (
      validUntil &&
      t({
        description: "Under a certificate: the last day it's good.",
        message: "Good until {day}",
        values: { day: day(validUntil) },
      })
    );
  };
}

/** What somebody earned, as the papers they are: from work in the company's color, from elsewhere on plain ground. */
export function CertificateShelf({
  certificates,
  company,
  name,
}: {
  certificates: readonly Shown[];
  company: Company;
  name: string;
}) {
  const day = useRecordDay();
  const toStanding = useStanding();

  return (
    <CourseShelf>
      {certificates.map((certificate) => {
        const { code, doneOn, id, picture, title } = certificate;

        return (
          <CourseCover
            art={
              <Paper
                company={code ? company : undefined}
                name={name}
                picture={picture ?? getSticker("certificate")}
              />
            }
            ground={code ? { company: company.color } : "neutral"}
            key={id}
            open={code ? { href: getCertificatePath(code) } : undefined}
            picture={picture}
            title={title}
          >
            <span className="font-mono">{day(doneOn)}</span>
            <span>{toStanding(certificate)}</span>
          </CourseCover>
        );
      })}
    </CourseShelf>
  );
}
