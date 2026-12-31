import { FreshVisit } from "@/components/app/fresh-visit";
import { CloseCompany, ClosedCompany } from "@/components/data/closing";
import { KeptRows, TakeRows } from "@/components/data/data-rows";
import { SettingsPage } from "@/components/settings/settings-page";
import { HISTORY_PATH } from "@/components/settings/settings-places";
import { getCompanyPath } from "@/lib/company-paths";
import { getClosing } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { HistoryIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/data">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your data") };
}

async function YourData({ company: { address, name, role } }: { company: MyCompany }) {
  const [t, { closedAt, paysByCard }] = await Promise.all([getExtracted(), getClosing(address)]);

  return (
    <div className="flex flex-col gap-10">
      <PageSection>
        <PageSectionTitle>{t("Take it with you, any day")}</PageSectionTitle>
        <TakeRows company={address} />
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("How long we keep it")}</PageSectionTitle>
        <KeptRows />
      </PageSection>
      <ListGroup>
        <ListRowLink href={getCompanyPath(address, HISTORY_PATH)}>
          <ListRowIcon>
            <HistoryIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Change history")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
      {role === "owns" &&
        (closedAt ? (
          <FreshVisit>
            <ClosedCompany company={address} name={name} />
          </FreshVisit>
        ) : (
          <CloseCompany company={address} paysByCard={paysByCard} />
        ))}
    </div>
  );
}

export default async function DataPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      params={params}
      render={(company) => <YourData company={company} />}
      title={t("Your data")}
    />
  );
}
