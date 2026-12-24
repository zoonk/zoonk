import { getCompanyPath } from "@/lib/company-paths";
import { getRoles } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { getExtracted } from "next-intl/server";
import { COMPANY_FACTS_PATH, ROLES_PATH, useSettingsPlaces } from "./settings-places";

function SettingsRows({
  answers,
  company,
}: {
  /** What each says now, by its path. */
  answers: Record<string, string>;
  company: MyCompany;
}) {
  return (
    <ListGroup>
      {useSettingsPlaces(company).map(({ icon: Icon, label, path }) => (
        <ListRowLink href={getCompanyPath(company.address, path)} key={path}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          {answers[path] && <ListRowTrailing>{answers[path]}</ListRowTrailing>}
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

/** Each setting with its answer beside it. */
export async function SettingsList({ company }: { company: MyCompany }) {
  const [t, roles] = await Promise.all([getExtracted(), getRoles(company.address)]);
  const count = (role: string) => roles.find((row) => row.role === role)?.people ?? 0;

  return (
    <SettingsRows
      answers={{
        [COMPANY_FACTS_PATH]: company.name,
        [ROLES_PATH]: t({
          description: "Beside a setting: how many people run a company's training and lead teams.",
          message: "{runs} run it, {leads} lead",
          values: { leads: String(count("leads")), runs: String(count("runs") + count("owns")) },
        }),
      }}
      company={company}
    />
  );
}
