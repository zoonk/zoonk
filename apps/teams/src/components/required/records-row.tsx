import { getProofPath } from "@/lib/shown-proof";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Requirement } from "./part-words";

/** Whoever has a record of it, wherever it's from, and its records one press away. */
export function RecordsRow({
  company,
  required: { id, recorded },
}: {
  company: string;
  required: Requirement;
}) {
  const t = useExtracted();

  return (
    recorded > 0 && (
      <ListGroup>
        <ListRowLink href={getProofPath(company, { trainingIds: [id] })}>
          <ListRowIcon>
            <AwardIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "Row on a training's page: how many people have a record of having taken it, also from before the company used Zoonk. It opens the records.",
                message:
                  "{count, plural, one {# person has a record} other {# people have a record}}",
                values: { count: recorded },
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
