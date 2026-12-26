import { useNames } from "@/components/people/use-names";
import { getRequirementPath } from "@/lib/required-paths";
import { type readSheets } from "@zoonk/core/teams/required/read-sheets";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useMissingFields } from "./certificate-words";

type Sheet = z.output<typeof readSheets.output>["sheets"][number];

/** A certificate its law wouldn't take is no certificate to sign. Recording that class again says what isn't there. */
export function UnfinishedSheets({
  company,
  sheets,
  trainingId,
}: {
  company: string;
  sheets: readonly Sheet[];
  trainingId: string;
}) {
  const t = useExtracted();
  const nameMissing = useMissingFields();
  const toNames = useNames();
  const together = Map.groupBy(sheets, ({ missing }) => nameMissing(missing));

  return (
    <ListGroup className="mb-8 print:hidden">
      {[...together].map(([missing, some]) => (
        <ListRowLink href={getRequirementPath(company, trainingId, "/taught")} key={missing}>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "Over the names of people whose certificate can't be printed yet, since its law wants something on it that nobody said. {missing} is such as “Hours of study”. It opens the page that records the class.",
                message: "Say this first: {missing}",
                values: { missing },
              })}
            </ListRowTitle>
            <ListRowDescription>{toNames(some.map(({ name }) => name))}</ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
