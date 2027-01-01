import { FreshVisit } from "@/components/app/fresh-visit";
import { CloseCompany, ClosedCompany } from "@/components/data/closing";
import { KeptRows, TakeRows } from "@/components/data/data-rows";
import { KeptRow } from "@/components/data/kept-row";
import { SettingsPage } from "@/components/settings/settings-page";
import { HISTORY_PATH } from "@/components/settings/settings-places";
import { ValueRow } from "@/components/settings/value-row";
import { getCompanyPath } from "@/lib/company-paths";
import { getClosing } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { ListGroup } from "@zoonk/learn/_components/list-group";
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
        <PageSectionTitle>
          {t({
            description: "Title over a company's own files, each ready to download.",
            message: "Download",
          })}
        </PageSectionTitle>
        <TakeRows company={address} />
      </PageSection>
      <ListGroup>
        <KeptRow>
          <KeptRows />
        </KeptRow>
        <ValueRow
          icon={HistoryIcon}
          name={t("Change history")}
          open={{ href: getCompanyPath(address, HISTORY_PATH) }}
        />
      </ListGroup>
      {role === "owns" &&
        (closedAt ? (
          <FreshVisit>
            <ClosedCompany company={address} name={name} />
          </FreshVisit>
        ) : (
          <CloseCompany company={address} name={name} paysByCard={paysByCard} />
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
