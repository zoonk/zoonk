import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { VerdictBarFix, VerdictBarStruck } from "@zoonk/learn/_components/verdict-bar";
import { AwardIcon, LockIcon, ShareIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import {
  Mono,
  SceneBar,
  SceneBody,
  SceneCard,
  SceneHead,
  SceneRow,
  SceneRows,
  SceneTitle,
} from "./scene-kit";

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
    <SceneCard>
      <SceneHead title={t("Your essay · Second version")} />
      <SceneBody>
        <SceneTitle trail={<Mono>{t("Score")}</Mono>}>{t("By criterion")}</SceneTitle>
        <SceneRows>
          <Criterion name={t("Thesis")} share={0.8} value="4/5" />
          <Criterion name={t("Arguments")} share={0.6} value="3/5" />
          <Criterion name={t("Structure")} share={0.8} value="4/5" />
          <Criterion name={t("Language")} share={0.6} value="3/5" />
        </SceneRows>
        <div className="bg-muted/60 mt-4 rounded-lg px-4 py-3">
          <p className="text-base leading-7">
            {t("Their")} <VerdictBarStruck>{t("affect")}</VerdictBarStruck>{" "}
            <VerdictBarFix>{t("effect")}</VerdictBarFix> {t("on prices was small.")}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("“Effect” is the noun; “affect” is the verb.")}
          </p>
        </div>
        <SceneRows className="mt-3">
          <SceneRow lead={<DoneMark className="size-3.5" />}>
            <b className="font-semibold">{t("Since your last version:")}</b>{" "}
            <span className="font-normal">{t("Arguments 2 → 3")}</span>
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </SceneCard>
  );
}

export async function VersionChange() {
  const t = await getExtracted("marketing");

  const rows = [
    { after: "4", before: "3", name: t("Thesis") },
    { after: "3", before: "2", name: t("Arguments") },
    { after: "4", before: "4", name: t("Structure") },
    { after: "3", before: "3", name: t("Language") },
  ];

  return (
    <SceneCard>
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
    </SceneCard>
  );
}

export async function CertificateScene() {
  const t = await getExtracted("marketing");

  return (
    <SceneCard>
      <SceneBody className="pb-4">
        <div className="ring-border rounded-lg px-5 py-6 text-center ring-1 ring-inset">
          <AwardIcon aria-hidden="true" className="text-warning mx-auto size-8" />
          <p className="text-muted-foreground mt-3 text-xs font-medium tracking-wider uppercase">
            {t("Certificate")}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{t("Spanish, level B1")}</p>
          <p className="text-muted-foreground mt-1 text-sm">{t("Your name · 96 lessons")}</p>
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
    </SceneCard>
  );
}

export async function EssayErrors() {
  const t = await getExtracted("marketing");

  const errors = [
    {
      after: t("effect"),
      before: t("affect"),
      end: t("on prices was small."),
      rule: t("“Effect” is the noun; “affect” is the verb."),
      start: t("Their"),
    },
    {
      after: t("was"),
      before: t("were"),
      end: t("published in 2020."),
      rule: t("“Each” takes a singular verb."),
      start: t("Each of the studies"),
    },
    {
      after: t("Its"),
      before: t("It's"),
      end: t("impact grew every year."),
      rule: t("“Its” shows whose; “it's” means “it is”."),
      start: "",
    },
  ];

  return (
    <SceneCard>
      <SceneHead title={t("Language")} trail={<Mono>{t("3 marked")}</Mono>} />
      {errors.map((error) => (
        <div className="border-b px-5 py-4 last:border-b-0 sm:px-6" key={error.rule}>
          <p className="text-base leading-6 font-medium">
            {error.start && `${error.start} `}
            <VerdictBarStruck>{error.before}</VerdictBarStruck>{" "}
            <VerdictBarFix>{error.after}</VerdictBarFix>
            {` ${error.end}`}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">{error.rule}</p>
        </div>
      ))}
    </SceneCard>
  );
}
