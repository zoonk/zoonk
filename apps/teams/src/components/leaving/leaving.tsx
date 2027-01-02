import { CertificateShelf } from "@/components/certificates/certificate-shelf";
import { DoorPage } from "@/components/join/door-page";
import { CertificateView } from "@/components/required/certificate-view";
import { type Certificate } from "@zoonk/core/teams/proof/read-certificate";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { AddPasskey } from "./add-passkey";
import { SaveCertificates } from "./save-certificates";

type Props = {
  certificates: readonly Certificate[];
  company: { color: string | null; logo: string | null; name: string };
  /** Their last day, or null once it passed. */
  day: string | null;
  /** The one they log in with. */
  email: string;
  hasPasskey: boolean;
};

function LeavingPage({ certificates, company, day, email, hasPasskey }: Props) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [first] = certificates;

  return (
    <DoorPage
      below={
        first && (
          <PageSection className="gap-4">
            <PageSectionHeader>
              <PageSectionTitle>
                {t({
                  description: "Title of what somebody keeps when they leave a company.",
                  message: "Yours to keep",
                })}
              </PageSectionTitle>
              {!hasPasskey && <SaveCertificates count={certificates.length} />}
            </PageSectionHeader>
            <CertificateShelf
              certificates={certificates.map((certificate) => ({
                ...certificate,
                id: certificate.code,
                isWaiting: false,
              }))}
              company={company}
              name={first.name}
            />
          </PageSection>
        )
      }
      company={company}
      line={
        hasPasskey
          ? t({
              description:
                "As somebody leaves a company. They already have a passkey, so they still log in without their email there.",
              message: "What you learn for yourself stays yours. Your passkey opens it.",
            })
          : t({
              description:
                "As somebody leaves a company. {email} is their email there, which may close, and it's how they log in. A passkey opens what they learn for themselves without it.",
              message:
                "You log in with {email}. Add a passkey, and what you learn for yourself stays open without it.",
              values: { email },
            })
      }
      picture={hasPasskey ? null : getSticker("key")}
      title={
        day
          ? t({
              description:
                "Title for somebody who's leaving a company. {day} is their last day there, such as Friday, January 2.",
              message: "Your last day is {day}",
              values: {
                day: formatIsoDate({
                  isoDate: day,
                  locale,
                  role: "sentence",
                  today: day,
                  weekday: true,
                }),
              },
            })
          : t({
              description:
                "Title for somebody who left a company, over the certificates of the courses they finished there.",
              message: "Your time at {company}",
              values: { company: company.name },
            })
      }
    >
      {hasPasskey ? (
        first && <SaveCertificates count={certificates.length} isMain />
      ) : (
        <AddPasskey />
      )}
    </DoorPage>
  );
}

/**
 * Printed, it's their certificates alone, one to a sheet, so one press makes one file of them all.
 */
export function Leaving(props: Props) {
  return (
    <>
      <div className="print:hidden">
        <LeavingPage {...props} />
      </div>
      <div className="hidden print:block">
        {props.certificates.map((certificate) => (
          <div className="break-after-page last:break-after-auto" key={certificate.code}>
            <CertificateView certificate={certificate} />
          </div>
        ))}
      </div>
    </>
  );
}
