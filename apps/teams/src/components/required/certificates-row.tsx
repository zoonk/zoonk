import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function CertificatesRow({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/courses/certificates")}>
        <ListRowIcon>
          <AwardIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "Row that opens the certificates of whoever is reading, from work and elsewhere.",
              message: "Your certificates",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
