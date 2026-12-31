import { ENERGY_CHANGES, MAX_ENERGY } from "@zoonk/core/progress/energy";
import { GoalRing } from "@zoonk/learn/_components/goal-ring";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { XIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const TITLE_ID = "energy-how-it-works-title";

function Change({ amount, label, mark }: { amount: string; label: string; mark: React.ReactNode }) {
  return (
    <ListRow>
      <ListRowLeading>{mark}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{label}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="text-foreground">{amount}</ListRowTrailing>
      </ListRowBody>
    </ListRow>
  );
}

export async function EnergyHowItWorks() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const signed = (points: number) =>
    formatLocalizedNumber({
      locale,
      maximumFractionDigits: 1,
      percent: true,
      signed: true,
      value: points / MAX_ENERGY,
    });

  return (
    <PageSection aria-labelledby={TITLE_ID} className="max-w-column">
      <PageSectionTitle id={TITLE_ID}>{t("How it works")}</PageSectionTitle>
      <ListGroup>
        <Change
          amount={signed(ENERGY_CHANGES.correctAnswer)}
          label={t("Right answer")}
          mark={<DoneMark />}
        />
        <Change
          amount={signed(ENERGY_CHANGES.incorrectAnswer)}
          label={t("Wrong answer")}
          mark={<XIcon aria-hidden="true" className="text-destructive size-4" />}
        />
        <Change
          amount={signed(ENERGY_CHANGES.dayWithoutStudy)}
          label={t("Day without study")}
          mark={<GoalRing className="w-4" share={0} track="week" />}
        />
      </ListGroup>
    </PageSection>
  );
}
