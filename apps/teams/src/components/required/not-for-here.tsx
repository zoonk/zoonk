import { useLawPlaceName } from "@/components/laws/law-words";
import { readWords } from "@/lib/read-words";
import { getReadyLawPath, getRequirementPath } from "@/lib/required-paths";
import { type seeLaw } from "@zoonk/core/teams/required/see-law";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Elsewhere = NonNullable<z.output<typeof seeLaw.output>["notForHere"]>;

/** Nothing here is taken from anybody: whoever has this course keeps it. */
export function NotForHere({
  company,
  notForHere: { country, region, right },
}: {
  company: string;
  notForHere: Elsewhere;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const place = nameOf({ country, ...(region && { region }) });

  const getTitle = () => {
    if (!right) {
      return t({
        description:
          "On the page of a course on the law of another state or country, when we have none on the same subject for {place}, such as California, where the company is.",
        message: "We don’t have this course for {place} yet",
        values: { place },
      });
    }

    return t({
      description:
        "On the page of a course on the law of another state or country, over the name of the one for {place}, where the company is, such as Texas.",
      message: "This course isn’t the one for {place}",
      values: { place },
    });
  };

  return (
    <NoticeCard>
      <MapPinIcon aria-hidden="true" />
      <NoticeCardContent>
        <NoticeCardTitle>{getTitle()}</NoticeCardTitle>
        {right && (
          <>
            <NoticeCardDescription>{readWords(right.name, locale)}</NoticeCardDescription>
            <NoticeCardActions>
              <LearnLink
                className={buttonVariants({ size: "sm", variant: "outline" })}
                href={
                  right.trainingId
                    ? getRequirementPath(company, right.trainingId)
                    : getReadyLawPath(company, right.cardId)
                }
              >
                {t({
                  description:
                    "A button. Opens the training the law asks for where a company is, when it has the one for another place.",
                  message: "Open that one",
                })}
              </LearnLink>
            </NoticeCardActions>
          </>
        )}
      </NoticeCardContent>
    </NoticeCard>
  );
}
