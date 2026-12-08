import { ProductWindow } from "@/components/public/product-window";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { TricksterArt } from "@zoonk/learn/checkpoints/trickster-art";
import { TricksterShieldPlates } from "@zoonk/learn/checkpoints/trickster-shield";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { RotateCcwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { SceneBody, SceneHead, SceneRow, SceneRows } from "./scene-kit";

/** As core sizes them: a short fight each week, a bigger one when a part of the plan ends. */
const FIGHTS = {
  part: { broken: 5, questions: 10, toWin: 7 },
  week: { broken: 3, questions: 5, toWin: 4 },
} as const;

const LOST_WITH = 3;

type Fight = keyof typeof FIGHTS;

async function FightHead({ fight }: { fight: Fight }) {
  const t = await getExtracted("marketing");

  return (
    <SceneHead
      title={fight === "week" ? t("Challenge · This week") : t("Challenge · End of Chapter 3")}
    />
  );
}

async function FightScore({
  broken,
  fight,
  note,
}: {
  broken: number;
  fight: Fight;
  note?: string;
}) {
  const t = await getExtracted("marketing");
  const { questions, toWin } = FIGHTS[fight];

  return (
    <div className="min-w-0">
      <BigQuantity className="text-4xl">
        {t({
          description:
            "A quiz duel's score: the right answers so far, of the number needed to win, such as “3 of 5 to win”. The numbers are drawn large.",
          message:
            "{broken, plural, =0 {# of {count} to win} one {# of {count} to win} other {# of {count} to win}}",
          values: { broken, count: String(toWin) },
        })}
      </BigQuantity>
      <p className="text-muted-foreground mt-1 text-sm">
        {note ??
          t({
            description:
              "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
            message: "{count, plural, one {# question} other {# questions}}",
            values: { count: questions },
          })}
      </p>
    </div>
  );
}

export async function ChallengeScene({ fight }: { fight: Fight }) {
  const { broken, toWin } = FIGHTS[fight];

  return (
    <ProductWindow>
      <FightHead fight={fight} />
      <SceneBody>
        <div className="flex items-center gap-5">
          <TricksterArt className="size-24 sm:size-28" />
          <FightScore broken={broken} fight={fight} />
        </div>
        <div className="mt-6">
          <TricksterShieldPlates broken={broken} segments={toWin} />
        </div>
      </SceneBody>
    </ProductWindow>
  );
}

export async function ChallengeLost() {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <FightHead fight="week" />
      <SceneBody>
        <div className="flex items-center gap-5">
          <TricksterArt className="size-24 sm:size-28" outcome="lost" />
          <FightScore broken={LOST_WITH} fight="week" note={t("The rival won this time")} />
        </div>
        <div className="mt-6">
          <TricksterShieldPlates broken={LOST_WITH} segments={FIGHTS.week.toWin} />
        </div>
        <SceneRows className="mt-4 border-t">
          <SceneRow lead={<DoneMark className="size-3.5" />}>
            {t("You keep the points you earned")}
          </SceneRow>
          <SceneRow
            lead={<RotateCcwIcon aria-hidden="true" className="text-muted-foreground size-3.5" />}
            trail={
              <span className="border-input inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium">
                {t("Try again")}
              </span>
            }
          >
            {t("Try again this week")}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}
