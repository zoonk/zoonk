import { useLawPlaceName } from "@/components/laws/law-words";
import { SettleCard } from "@/components/look/settle-card";
import { readWords } from "@/lib/read-words";
import { getLawsPath, getReadyLawPath, getRequirementPath } from "@/lib/required-paths";
import { type seeLaw } from "@zoonk/core/teams/required/see-law";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type z } from "zod";

/** The course is on the law of somewhere else. Nothing is taken from anybody: whoever has it keeps it. */
export function OtherPlace({
  company,
  notForHere: { country, region, right },
}: {
  company: string;
  notForHere: NonNullable<z.output<typeof seeLaw.output>["notForHere"]>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const place = nameOf({ country, ...(region && { region }) });

  const getHref = () => {
    if (!right) {
      return getLawsPath(company);
    }

    return right.trainingId
      ? getRequirementPath(company, right.trainingId)
      : getReadyLawPath(company, right.cardId);
  };

  return (
    <SettleCard
      line={right && readWords(right.name, locale)}
      title={
        right
          ? t({
              description:
                "On the page of a course on the law of another state or country, over the name of the one for {place}, where the company is, such as Texas.",
              message: "This course isn’t the one for {place}",
              values: { place },
            })
          : t({
              description:
                "On the page of a course on the law of another state or country, when we have none on the same subject for {place}, such as California, where the company is.",
              message: "We don’t have this course for {place} yet",
              values: { place },
            })
      }
    >
      <EnterLink data-slot="button" href={getHref()} size="lg">
        {right
          ? t({
              description:
                "A button. Opens the training the law asks for where a company is, when it has the one for another place.",
              message: "Open that one",
            })
          : t({
              description: "A button. Opens the list of the laws on training where a company is.",
              message: "See what applies",
            })}
      </EnterLink>
    </SettleCard>
  );
}
