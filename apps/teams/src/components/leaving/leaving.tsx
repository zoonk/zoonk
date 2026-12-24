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
import { AwardIcon, BookOpenIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** `opensUntil` is the last day its code opens it here. */
type Kept = Certificate & { opensUntil: string };

function CertificateRow({
  certificate: { code, doneOn, opensUntil, title },
}: {
  certificate: Kept;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const words = (isoDate: string) =>
    formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });

  return (
    <ListRowLink href={`/certificate/${code}`}>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {t({
            description:
              "Under a certificate of somebody who leaves a company: the last day they can open it on our site. {day} is a date.",
            message: "Opens until {day}",
            values: { day: words(opensUntil) },
          })}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>{words(doneOn)}</ListRowTrailing>
    </ListRowLink>
  );
}

/** What goes with somebody, and what closes. */
function LeavingPage({
  certificates,
  company,
  day,
}: {
  certificates: readonly Kept[];
  company: { color: string | null; logo: string | null; name: string };
  /** Their last. */
  day: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <StepPage
      bar={certificates.length > 0 && <PrintBar />}
      mark={<CompanyName {...company} />}
      title={t("Your last day at {company}", { company: company.name })}
    >
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title of what somebody keeps when they leave a company.",
            message: "Yours",
          })}
        </PageSectionTitle>
        <ListGroup>
          {certificates.map((certificate) => (
            <CertificateRow certificate={certificate} key={certificate.code} />
          ))}
          <ListRow>
            <ListRowIcon>
              <UserRoundIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "Row that opens somebody's private learning on zoonk.com, apart from their company's.",
                  message: "Your own Zoonk",
                })}
              </ListRowTitle>
              <ListRowDescription>
                {t("It stays as it is, without {company}’s plan", { company: company.name })}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        </ListGroup>
      </PageSection>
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
    </StepPage>
  );
}

/**
 * For somebody whose last day is set. Printed, it's their certificates alone, one to a sheet, so one press makes one
 * file of them all.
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
