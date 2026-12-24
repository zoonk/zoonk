import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { CalendarCheckIcon, LifeBuoyIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const ICONS = { helpers: LifeBuoyIcon, records: SchoolIcon, year: CalendarCheckIcon };

/** Why no student can sign in, and the one thing that changes it. */
export function KeysMissing({ missing }: { missing: keyof typeof ICONS }) {
  const t = useExtracted();
  const Icon = ICONS[missing];

  const titles = {
    helpers: t("Who answers when a student asks for help?"),
    records: t("Students sign in once your school is confirmed"),
    year: t("That school year is closed."),
  };

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{titles[missing]}</EmptyTitle>
        {missing === "helpers" && (
          <EmptyDescription>{t("Your school picks two people first.")}</EmptyDescription>
        )}
      </EmptyHeader>
      {missing === "helpers" && (
        <EmptyContent>
          <LearnLink className={buttonVariants()} href="/settings/students">
            {t("Pick them")}
          </LearnLink>
        </EmptyContent>
      )}
    </Empty>
  );
}
