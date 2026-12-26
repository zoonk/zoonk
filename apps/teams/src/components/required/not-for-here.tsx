"use client";

import { useLawPlaceName } from "@/components/laws/law-words";
import { readWords } from "@/lib/read-words";
import { getReadyLawPath, getRequirementPath } from "@/lib/required-paths";
import { findLawCard } from "@zoonk/core/requirements/requirements";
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
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useSetUp } from "./set-up";
import { useLawOften } from "./use-rule-words";

type Elsewhere = NonNullable<z.output<typeof seeLaw.output>["notForHere"]>;
type Right = NonNullable<Elsewhere["right"]>;

function GiveRight({ company, right }: { company: string; right: Right }) {
  const t = useExtracted();
  const { cardId, taught, trainingId } = right;
  const { pending, setUp } = useSetUp({ cardIds: [cardId], company, isGiving: true });

  if (taught === "here" && !trainingId) {
    return (
      <Button busy={pending} onClick={setUp} size="sm">
        {t({
          description:
            "A button. Beside the course the law asks for where a company is, when it has the one for another place: opens who gets the right one.",
          message: "Give that one",
        })}
      </Button>
    );
  }

  return (
    <LearnLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={trainingId ? getRequirementPath(company, trainingId) : getReadyLawPath(company, cardId)}
    >
      {t({
        description:
          "A button. Opens the training the law asks for where a company is, when it has the one for another place.",
        message: "Open that one",
      })}
    </LearnLink>
  );
}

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
  const often = useLawOften();
  const nameOf = useLawPlaceName();
  const place = nameOf({ country, ...(region && { region }) });
  const card = right && findLawCard(right.cardId);

  const getTitle = () => {
    if (!right) {
      return t({
        description:
          "On the page of a course on the law of another state or country, when we have none on the same subject for {place}, such as California, where the company is.",
        message: "We don’t have this course for {place} yet",
        values: { place },
      });
    }

    return right.isOrdered
      ? t({
          description:
            "On the page of a course on a law, over the name of the one a company needs instead, since this one is for another state or country. {place} is where the company is, such as New York.",
          message: "In {place}, the law asks for another course",
          values: { place },
        })
      : t({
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
        {card && (
          <NoticeCardDescription>
            {[readWords(card.name, locale), right.isOrdered && often(right)]
              .filter(Boolean)
              .join(", ")}
          </NoticeCardDescription>
        )}
        {right && (
          <NoticeCardActions>
            <GiveRight company={company} right={right} />
          </NoticeCardActions>
        )}
      </NoticeCardContent>
    </NoticeCard>
  );
}
