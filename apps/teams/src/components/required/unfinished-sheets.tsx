import { SettleCard } from "@/components/look/settle-card";
import { useNames } from "@/components/people/use-names";
import { getRequirementPath } from "@/lib/required-paths";
import { type readSheets } from "@zoonk/core/teams/required/read-sheets";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useMissingFields } from "./certificate-words";

type Sheet = z.output<typeof readSheets.output>["sheets"][number];

function useWhatToAdd(): (sheet: Sheet) => string {
  const t = useExtracted();
  const nameMissing = useMissingFields();

  return ({ by, missing }) =>
    by && missing.every((field) => field === "instructorQualifications")
      ? t({
          description:
            "Over a button that opens where it's said: certificates can't be printed yet, since the law wants on them the profession of whoever taught the class, and the number they're registered with. {name} is that teacher.",
          message: "Add {name}’s profession and registration",
          values: { name: by },
        })
      : t({
          description:
            "Over a button that opens where it's said: certificates can't be printed yet, since the law wants something on them that nobody said. {missing} is such as “Hours of study”.",
          message: "Add this first: {missing}",
          values: { missing: nameMissing(missing) },
        });
}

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
  const toAdd = useWhatToAdd();
  const toNames = useNames();

  return (
    <div className="mb-8 flex flex-col gap-4 print:hidden">
      {[...Map.groupBy(sheets, (sheet) => toAdd(sheet))].map(([title, some]) => (
        <SettleCard
          key={title}
          line={t({
            description:
              "Under what somebody has to add before certificates can be printed: whose certificates they are.",
            message: "On the certificates of {names}",
            values: { names: toNames(some.map(({ name }) => name)) },
          })}
          title={title}
        >
          <EnterLink
            data-slot="button"
            href={getRequirementPath(company, trainingId, "/taught")}
            size="lg"
          >
            {t({
              description: "A button. Adds something a page just named, such as a policy.",
              message: "Add it",
            })}
          </EnterLink>
        </SettleCard>
      ))}
    </div>
  );
}
