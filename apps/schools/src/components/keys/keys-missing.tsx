import { getSetupPath } from "@/lib/setup-paths";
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
import { CalendarCheckIcon, KeyRoundIcon, LifeBuoyIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const ICONS = {
  age: SchoolIcon,
  ask: KeyRoundIcon,
  helpers: LifeBuoyIcon,
  records: SchoolIcon,
  year: CalendarCheckIcon,
};

/** Why no student can log in yet and, only for whoever can change that, the way to it. */
export function KeysMissing({
  canChange,
  missing,
  schoolId,
}: {
  canChange: boolean;
  missing: keyof typeof ICONS;
  schoolId: string;
}) {
  const t = useExtracted();
  const Icon = ICONS[missing];

  if (missing === "year") {
    return <MissingStep icon={Icon} title={t("That school year is closed.")} />;
  }

  if (missing === "age") {
    return (
      <MissingStep
        description={t("Your school has to sign up for students this young.")}
        icon={Icon}
        title={t("This class can’t log in")}
      />
    );
  }

  if (missing === "ask") {
    return (
      <MissingStep icon={Icon} title={t("Your students can’t log in yet")}>
        <LearnLink className={buttonVariants()} href={getSetupPath(schoolId, "students")}>
          {t("Let them log in")}
        </LearnLink>
      </MissingStep>
    );
  }

  if (!canChange) {
    return (
      <MissingStep
        description={
          missing === "helpers"
            ? t("Your school’s leaders still have to pick two people students can ask for.")
            : t("Your school’s leaders still have to confirm the school.")
        }
        icon={Icon}
        title={t("Your students can’t log in yet")}
      />
    );
  }

  return missing === "helpers" ? (
    <MissingStep
      icon={Icon}
      title={t("Pick two people students can ask for. Students log in only after that.")}
    >
      <LearnLink className={buttonVariants()} href="/settings/talk">
        {t("Pick them")}
      </LearnLink>
    </MissingStep>
  ) : (
    <MissingStep icon={Icon} title={t("Confirm your school. Students log in only after that.")}>
      <LearnLink className={buttonVariants()} href={getSetupPath(schoolId, "agreement")}>
        {t({ description: "[open-action] Opens what waits for someone.", message: "Open" })}
      </LearnLink>
    </MissingStep>
  );
}

function MissingStep({
  children,
  description,
  icon: Icon,
  title,
}: {
  children?: React.ReactNode;
  description?: string;
  icon: (typeof ICONS)[keyof typeof ICONS];
  title: string;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
