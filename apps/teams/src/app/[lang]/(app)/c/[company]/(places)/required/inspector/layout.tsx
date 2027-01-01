import { CompanyChildPage } from "@/components/app/company-child-page";
import { ProofFilters } from "@/components/required/proof-filters";
import { getMyPlace } from "@/lib/my-company";
import { getGroups } from "@/lib/reads";
import { getRequired } from "@/lib/required-reads";
import { getInspectorTitle, getRequiredTitle } from "@/lib/required-words";

type Props = LayoutProps<"/[lang]/c/[company]/required/inspector">;

async function Filtered({ children, params }: Props) {
  const { address } = await getMyPlace({ params, place: "required" });

  const [{ today, trainings }, groups] = await Promise.all([
    getRequired(address),
    getGroups(address),
  ]);

  return (
    <ProofFilters
      company={address}
      groups={groups.map(({ id, name }) => ({ id, name }))}
      today={today}
      trainings={trainings.map(({ id, title }) => ({ id, title }))}
    >
      {children}
    </ProofFilters>
  );
}

/** What's picked stays in place, and keeps the focus, while the records under it change with the address. */
export default async function InspectorLayout({ children, params }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getInspectorTitle()}
    >
      <Filtered params={params}>{children}</Filtered>
    </CompanyChildPage>
  );
}
