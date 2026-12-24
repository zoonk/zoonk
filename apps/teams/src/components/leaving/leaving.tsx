import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { type KeptCertificate } from "@zoonk/core/teams/leaving/list-kept";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { AwardIcon, BookOpenIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function CertificateRow({
  certificate: { code, doneOn, title },
}: {
  certificate: KeptCertificate;
}) {
  const locale = useAppLocale();

  return (
    <ListRow>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription className="font-mono select-all">{code}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        {formatIsoDate({ isoDate: doneOn, locale, today: doneOn, year: "always" })}
      </ListRowTrailing>
    </ListRow>
  );
}

/** For somebody whose last day is set: what goes with them, and what closes. */
export function Leaving({
  certificates,
  company,
  day,
}: {
  certificates: readonly KeptCertificate[];
  company: { color: string | null; logo: string | null; name: string };
  /** Their last. */
  day: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <StepPage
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
