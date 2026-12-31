import { CertificateView } from "@/components/required/certificate-view";
import { PrintBar } from "@/components/required/print-bar";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { type Certificate } from "@zoonk/core/teams/proof/read-certificate";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { MAIN_URL } from "@zoonk/utils/url";
import { AwardIcon, BookOpenIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function CertificateRow({ certificate: { code, doneOn, title } }: { certificate: Certificate }) {
  const locale = useAppLocale();

  return (
    <ListRowLink href={`/certificate/${code}`}>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {formatIsoDate({ isoDate: doneOn, locale, today: doneOn, year: "always" })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

function LeavingPage({
  certificates,
  company,
  day,
  email,
}: {
  certificates: readonly Certificate[];
  company: { color: string | null; logo: string | null; name: string };
  /** Their last day, or null once it passed. */
  day: string | null;
  /** The one they log in with. */
  email: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <StepPage
      bar={
        certificates.length > 0 && (
          <PrintBar
            label={t({
              description:
                "A button. Saves the certificates of somebody who leaves a company as one file. The company can delete its copies once they left.",
              message:
                "{count, plural, one {Save your certificate} other {Save your certificates}}",
              values: { count: certificates.length },
            })}
          />
        )
      }
      mark={<CompanyName {...company} />}
      title={
        day
          ? t("Your last day at {company}", { company: company.name })
          : t({
              description:
                "Title for somebody who left a company, over the certificates of the courses they finished there.",
              message: "Your time at {company}",
              values: { company: company.name },
            })
      }
    >
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title of what somebody keeps when they leave a company.",
            message: "Yours to keep",
          })}
        </PageSectionTitle>
        <ListGroup>
          {certificates.map((certificate) => (
            <CertificateRow certificate={certificate} key={certificate.code} />
          ))}
          <ListRowLink href={new URL("/profile", MAIN_URL).toString()}>
            <ListRowIcon>
              <UserRoundIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("What you learn for yourself")}</ListRowTitle>
              <ListRowDescription className="wrap-anywhere">
                {t({
                  description:
                    "Under what somebody learns for themselves, as they leave a company. {email} is their email there, which may close. The row opens their Zoonk profile, where a passkey is added.",
                  message: "You log in with {email}. Add a passkey, and you can without it.",
                  values: { email },
                })}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      </PageSection>
      {day && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title of what a company keeps when somebody leaves it.",
              message: "Theirs",
            })}
          </PageSectionTitle>
          <ListGroup>
            <ListRow>
              <ListRowIcon>
                <BookOpenIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{t("Their courses")}</ListRowTitle>
                <ListRowDescription>
                  {t({
                    description:
                      "Under what closes when somebody leaves a company. {day} is their last day.",
                    message: "Open until {day}",
                    values: {
                      day: formatIsoDate({ isoDate: day, locale, today: day, weekday: true }),
                    },
                  })}
                </ListRowDescription>
              </ListRowContent>
            </ListRow>
          </ListGroup>
        </PageSection>
      )}
    </StepPage>
  );
}

/**
 * Printed, it's their certificates alone, one to a sheet, so one press makes one file of them all.
 */
export function Leaving(props: React.ComponentProps<typeof LeavingPage>) {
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
