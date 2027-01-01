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

/** Everything on it grows with its card. */
const PAPER = { height: "76%", padding: "7cqw", width: "82%" };
const MARK = { height: "11cqw", width: "11cqw" };
const NAME = { fontSize: "7.5cqw", lineHeight: 1.2, maxWidth: "65%" };

const SEAL = {
  bottom: "5cqw",
  height: "27cqw",
  insetInlineEnd: "5cqw",
  rotate: "6deg",
  width: "27cqw",
};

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
      <span
        className="bg-background ring-foreground/10 relative flex flex-col justify-between rounded-sm ring-1"
        style={PAPER}
      >
        <span className="flex *:size-full" style={MARK}>
          {company && <CompanyMark {...company} />}
        </span>
        <span className="line-clamp-2 font-semibold tracking-tight" style={NAME}>
          {name}
        </span>
        <span className="absolute" style={SEAL}>
          <LessonPicture className="size-full" picture={picture} size={SEAL_SIZE} />
        </span>
      </span>
    </span>
  );
}

/** The one fact under each: that it's being checked, the last day it's good or the day it was earned. */
function useFact() {
  const t = useExtracted();
  const day = useRecordDay();

  return ({ doneOn, isWaiting, validUntil }: Shown): string => {
    if (isWaiting) {
      return t({
        description:
          "Under a certificate somebody sent: whoever runs training hasn't looked at it yet.",
        message: "Your company is checking it",
      });
    }

    return validUntil
      ? t({
          description: "Under a certificate: the last day it's good.",
          message: "Good until {day}",
          values: { day: day(validUntil) },
        })
      : day(doneOn);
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
  const toFact = useFact();

  return (
    <CourseShelf>
      {certificates.map((certificate) => {
        const { code, id, picture, title } = certificate;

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
            {toFact(certificate)}
          </CourseCover>
        );
      })}
    </CourseShelf>
  );
}
