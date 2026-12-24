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
import { LifeBuoyIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Why no student can sign in yet, and the one thing that changes it. */
export function KeysMissing({ missing }: { missing: "helpers" | "records" }) {
  const t = useExtracted();
  const Icon = missing === "helpers" ? LifeBuoyIcon : SchoolIcon;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          {missing === "helpers"
            ? t("Who answers when a student asks for help?")
            : t("Students sign in once your school is confirmed")}
        </EmptyTitle>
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
