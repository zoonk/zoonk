import { PLAN_CARD_CLASS, PLAN_NAME_ROW_CLASS } from "@/components/pricing/plan-includes";
import { type Allowance as PlanAllowance, getReachedCap } from "@zoonk/core/entitlements/contract";
import { AllowanceBack } from "@zoonk/learn/_components/allowance-back";
import { type Allowance, AllowanceCells } from "@zoonk/learn/_components/limit-row";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleCheckIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const FREE_ALLOWANCE_ID = "free-allowance";

type AllowanceLine = {
  allowance: Allowance;
  /** Set once it's used up, for one that comes back on a day. */
  cap?: ReturnType<typeof getReachedCap>;
  id: string;
  title: string;
};

function toItemAllowance(
  allowance: PlanAllowance,
  { kind, period }: { kind: "lessonStart" | "upload"; period: "day" | "rolling" },
): Allowance | null {
  const item = allowance.items.find((entry) => entry.kind === kind);
  const total = period === "day" ? item?.dailyLimit : item?.rollingLimit;

  if (!item || total === null || total === undefined || item.remaining === null) {
    return null;
  }

  return { left: item.remaining, total };
}

function toGoalAllowance({ activeGoals }: PlanAllowance): Allowance | null {
  if (activeGoals.limit === null) {
    return null;
  }

  return { left: Math.max(0, activeGoals.limit - activeGoals.used), total: activeGoals.limit };
}

async function AllowanceLineRow({ line }: { line: AllowanceLine }) {
  const t = await getExtracted();

  const left = t({
    description:
      "On the Free card of the subscription page, how much of an allowance is left, such as “6 of 20 left”.",
    message: "{left, number} of {total, number} left",
    values: { left: line.allowance.left, total: line.allowance.total },
  });

  return (
    <li className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-medium">{line.title}</span>
        <span className="text-muted-foreground font-mono text-sm tabular-nums">
          {line.cap ? <AllowanceBack cap={line.cap}>{left}</AllowanceBack> : left}
        </span>
      </div>
      <AllowanceCells allowance={line.allowance} size="screen" />
    </li>
  );
}

export async function FreeAllowance({ allowance }: { allowance: PlanAllowance }) {
  const t = await getExtracted();

  const lines: AllowanceLine[] = [
    {
      allowance: toItemAllowance(allowance, { kind: "lessonStart", period: "rolling" }),
      cap: getReachedCap({ allowance, kind: "lessonStart" }),
      id: "lessons",
      title: t({
        description:
          "On the Free card of the subscription page, names the lessons a learner can start in 30 days.",
        message: "Lessons",
      }),
    },
    {
      allowance: toGoalAllowance(allowance),
      id: "goals",
      title: t({
        description:
          "On the Free card of the subscription page, names how many goals a learner can follow at the same time.",
        message: "Goals at once",
      }),
    },
    {
      allowance: toItemAllowance(allowance, { kind: "upload", period: "day" }),
      cap: getReachedCap({ allowance, kind: "upload" }),
      id: "uploads",
      title: t({
        description:
          "On the Free card of the subscription page, names the files a learner can upload today.",
        message: "Uploads today",
      }),
    },
  ].filter((line): line is AllowanceLine => line.allowance !== null);

  return (
    <section
      aria-labelledby={FREE_ALLOWANCE_ID}
      className={cn(SURFACE_CLASS, PLAN_CARD_CLASS, "gap-6 @3xl:row-span-4 @3xl:self-start")}
    >
      <div className={PLAN_NAME_ROW_CLASS}>
        <h2 className="text-section" id={FREE_ALLOWANCE_ID}>
          {t({ description: "[plan-name] The free plan's name.", message: "Free" })}
        </h2>
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <CircleCheckIcon aria-hidden="true" className="size-4" />
          {t({
            description:
              "On the Free card, for a learner who doesn't have Plus: it tells them this card is what they have today. Don't call it a “plan” or use your language's word for the learner's study plan.",
            message: "What you have now",
          })}
        </span>
      </div>

      <ul className="flex flex-col gap-5">
        {lines.map((line) => (
          <AllowanceLineRow key={line.id} line={line} />
        ))}
      </ul>
    </section>
  );
}
