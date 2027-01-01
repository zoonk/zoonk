import { OpenAgainButton } from "@/components/data/closing";
import { getCompanyPath } from "@/lib/company-paths";
import { runsCompany } from "@/lib/places";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function ClosedHome({ company }: { company: MyCompany }) {
  const t = useExtracted();
  const { address, name, role } = company;

  return (
    <>
      <div className="flex flex-col items-start gap-5 pt-4">
        <p className="text-title text-balance">
          {t({
            description:
              "On the first page of a company that closed its account. {company} is the company's name.",
            message: "{company} is closed",
            values: { company: name },
          })}
        </p>
        {role === "owns" && <OpenAgainButton company={address} />}
      </div>
      {runsCompany(company) && (
        <ListGroup>
          <ListRowLink href={getCompanyPath(address, "/settings/data")}>
            <ListRowIcon>
              <DownloadIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Your data")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
    </>
  );
}
