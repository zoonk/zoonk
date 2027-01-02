import { MonthlyPrice } from "@/components/pricing/monthly-price";
import { AppFolder, OneApp } from "@zoonk/learn/how-it-works/study-apps";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Drawing, Scene } from "@zoonk/ui/components/poster";
import { type Tone, em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { DrawnCard } from "./poster-art";

/** What someone would pay for app by app, beside one subscription and its price. */
export async function CostSection({
  flip = false,
  tone = "mint",
}: {
  flip?: boolean;
  tone?: Tone;
}) {
  const t = await getExtracted("marketing");

  return (
    <IdeaField
      flip={flip}
      headline={t.rich({
        description:
          "Over a drawing of nine study apps in a phone folder, and one app that does what all of them do. <em> marks the part on its own line.",
        message: "A folder of apps. <em>Or just one.</em>",
        values: { em },
      })}
      lead={t("One subscription covers every goal you have: the exam, the language, the next job.")}
      scene={
        <Scene height={860} phone={560}>
          <Drawing at={[20, 40, 420, -4]} phone={[12, 14, 284, -4]}>
            <AppFolder />
          </Drawing>
          <DrawnCard at={[146, 376, 420, 2]} layer={3} phone={[70, 244, 286, 2]} spoken>
            <OneApp price={<MonthlyPrice />} title="Zoonk Plus" />
          </DrawnCard>
        </Scene>
      }
      tone={tone}
    >
      <Link className="st-more st-idea-link" href="/pricing">
        {t("See prices")}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}
