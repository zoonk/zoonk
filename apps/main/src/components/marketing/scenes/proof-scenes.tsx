import { ProductWindow } from "@/components/public/product-window";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { VerdictBarFix, VerdictBarStruck } from "@zoonk/learn/_components/verdict-bar";
import { AwardIcon, LockIcon, ShareIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  Mono,
  SceneBar,
  SceneBody,
  SceneFacts,
  SceneHead,
  SceneRow,
  SceneRows,
  SceneTitle,
} from "./scene-kit";

const MARKS = {
  fix: (chunks: ReactNode) => <VerdictBarFix>{chunks}</VerdictBarFix>,
  struck: (chunks: ReactNode) => <VerdictBarStruck>{chunks}</VerdictBarStruck>,
};

function feedbackSentence(chunks: ReactNode) {
  return <p className="text-base leading-7">{chunks}</p>;
}

function errorSentence(chunks: ReactNode) {
  return <p className="text-base leading-6 font-medium">{chunks}</p>;
}

function ruleLine(chunks: ReactNode) {
  return <p className="text-muted-foreground mt-1 text-sm">{chunks}</p>;
}

function Criterion({ name, share, value }: { name: string; share: number; value: string }) {
  return (
    <SceneRow
      lead={<span className="bg-foreground/60 size-2 rounded-full" />}
      trail={
        <>
          <span className="w-20 shrink-0 sm:w-28">
            <SceneBar share={share} />
          </span>
          <Mono className="text-foreground w-8 text-end">{value}</Mono>
        </>
      }
    >
      {name}
    </SceneRow>
  );
}

export async function EssayFeedback() {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneHead title={t("Your essay · Second version")} />
      <SceneBody>
        <SceneTitle trail={<Mono>{t("Score")}</Mono>}>{t("By criterion")}</SceneTitle>
        <SceneRows>
          <Criterion name={t("Thesis")} share={0.8} value="4/5" />
          <Criterion name={t("Arguments")} share={0.6} value="3/5" />
          <Criterion name={t("Structure")} share={0.8} value="4/5" />
          <Criterion
            name={t({
              description:
                "[speaking-criterion] The use-of-language criterion for an essay, and the heading over its language corrections.",
              message: "Language",
            })}
            share={0.6}
            value="3/5"
          />
        </SceneRows>
        <div className="bg-muted/60 mt-4 rounded-lg px-4 py-3">
          {t.rich({
            description:
              "A sentence from a learner's essay written in your language, then the rule it breaks. <struck> is the learner's wrong word and <fix> the correction right after it. Write a mistake learners writing in your language really make, with a rule that explains it; it needn't match the English mistake.",
            message:
              "<sentence>Their <struck>affect</struck> <fix>effect</fix> on prices was small.</sentence><rule>“Effect” is the noun; “affect” is the verb.</rule>",
            values: { ...MARKS, rule: ruleLine, sentence: feedbackSentence },
          })}
        </div>
        <SceneRows className="mt-3">
          <SceneRow lead={<DoneMark className="size-3.5" />}>
            <b className="font-semibold">{t("Since your last version:")}</b>{" "}
            <span className="font-normal">{t("Arguments 2 → 3")}</span>
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

export async function VersionChange() {
  const t = await getExtracted("marketing");

  const rows = [
    { after: "4", before: "3", name: t("Thesis") },
    { after: "3", before: "2", name: t("Arguments") },
    { after: "4", before: "4", name: t("Structure") },
    {
      after: "3",
      before: "3",
      name: t({
        description:
          "[speaking-criterion] The use-of-language criterion for an essay, and the heading over its language corrections.",
        message: "Language",
      }),
    },
  ];

  return (
    <ProductWindow>
      <SceneHead title={t("Since your last version")} />
      <SceneBody className="py-2">
        <SceneRows>
          {rows.map((row) => {
            const better = row.after !== row.before;

            return (
              <SceneRow
                key={row.name}
                lead={
                  better ? (
                    <DoneMark className="size-3.5" />
                  ) : (
                    <span className="bg-foreground/20 size-2 rounded-full" />
                  )
                }
                muted={!better}
                trail={
                  <span className="font-mono text-xs tabular-nums">
                    {better && <span className="text-muted-foreground">{`${row.before} → `}</span>}
                    {`${row.after}/5`}
                  </span>
                }
              >
                {row.name}
              </SceneRow>
            );
          })}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

/** A language level by default; `career` names the example career course instead. */
export async function CertificateScene({ of = "language" }: { of?: "career" | "language" }) {
  const [t, { career }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);

  return (
    <ProductWindow>
      <SceneBody className="pb-4">
        <div className="ring-border rounded-lg px-5 py-6 text-center ring-1 ring-inset">
          <AwardIcon aria-hidden="true" className="text-warning mx-auto size-8" />
          <p className="text-muted-foreground mt-3 text-xs font-medium tracking-wider uppercase">
            {t("Certificate")}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
            {of === "career" ? career.name : t("Spanish, level B1")}
          </p>
          <p className="text-muted-foreground mt-1 text-sm text-balance">
            <SceneFacts text={t("Your name · 96 lessons")} />
          </p>
        </div>
        <div className="mt-4 flex gap-2">
          <span className="border-input inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium">
            <ShareIcon aria-hidden="true" className="size-4" />
            {t("Share")}
          </span>
          <span className="border-input inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium">
            {t("Add to LinkedIn")}
          </span>
        </div>
      </SceneBody>
      <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-3 text-sm sm:px-6">
        <LockIcon aria-hidden="true" className="size-4" />
        {t("Opens with a subscription")}
      </div>
    </ProductWindow>
  );
}

export async function EssayErrors() {
  const t = await getExtracted("marketing");

  const errors = [
    [
      "affect",
      t.rich({
        description:
          "A sentence from a learner's essay written in your language, then the rule it breaks. <struck> is the learner's wrong word and <fix> the correction right after it. Write a mistake learners writing in your language really make, with a rule that explains it; it needn't match the English mistake.",
        message:
          "<sentence>Their <struck>affect</struck> <fix>effect</fix> on prices was small.</sentence><rule>“Effect” is the noun; “affect” is the verb.</rule>",
        values: { ...MARKS, rule: ruleLine, sentence: errorSentence },
      }),
    ],
    [
      "were",
      t.rich({
        description:
          "A sentence from a learner's essay written in your language, then the rule it breaks. <struck> is the learner's wrong word and <fix> the correction right after it. Write a mistake learners writing in your language really make, with a rule that explains it; it needn't match the English mistake.",
        message:
          "<sentence>Each of the studies <struck>were</struck> <fix>was</fix> published in 2020.</sentence><rule>“Each” takes a singular verb.</rule>",
        values: { ...MARKS, rule: ruleLine, sentence: errorSentence },
      }),
    ],
    [
      "its",
      t.rich({
        description:
          "A sentence from a learner's essay written in your language, then the rule it breaks. <struck> is the learner's wrong word and <fix> the correction right after it. Write a mistake learners writing in your language really make, with a rule that explains it; it needn't match the English mistake.",
        message:
          "<sentence><struck>It's</struck> <fix>Its</fix> impact grew every year.</sentence><rule>“Its” shows whose; “it's” means “it is”.</rule>",
        values: { ...MARKS, rule: ruleLine, sentence: errorSentence },
      }),
    ],
  ] as const;

  return (
    <ProductWindow>
      <SceneHead
        title={t({
          description:
            "[speaking-criterion] The use-of-language criterion for an essay, and the heading over its language corrections.",
          message: "Language",
        })}
        trail={<Mono>{t("3 marked")}</Mono>}
      />
      {errors.map(([key, error]) => (
        <div className="border-b px-5 py-4 last:border-b-0 sm:px-6" key={key}>
          {error}
        </div>
      ))}
    </ProductWindow>
  );
}
