"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted, useFormatter } from "next-intl";
import { type ReactNode } from "react";
import { DoneMark } from "../_components/status-mark";
import { useLanguageNameInSentence } from "../_utils/use-language-name";
import { LearnLink } from "../learn-link";

function useMeaning(facts: CertificateFacts): string[] {
  const t = useExtracted();
  const nameNote = t("Names aren’t checked against an ID.");

  if (facts.kind === "languageLevel") {
    const cefr = t(
      "Levels are aligned with the CEFR, the Common European Framework of Reference for Languages. This is not an official exam result.",
    );

    return [
      t("For finishing this level, studying at least half of its lessons."),
      `${cefr} ${nameNote}`,
    ];
  }

  return [
    facts.courseLevel
      ? t("For finishing every lesson and challenge of this level.")
      : t("For finishing every lesson and challenge of this plan."),
    `${t("A record of completion on Zoonk, not academic credit.")} ${nameNote}`,
  ];
}

export function CertificateMeaning({ facts }: { facts: CertificateFacts }) {
  const t = useExtracted();
  const paragraphs = useMeaning(facts);

  return (
    <section aria-labelledby="certificate-meaning" className="max-w-column">
      <h2 className="text-section" id="certificate-meaning">
        {t("What this certificate means")}
      </h2>
      {paragraphs.map((paragraph) => (
        <p className="text-muted-foreground text-reading mt-2.5 leading-relaxed" key={paragraph}>
          {paragraph}
        </p>
      ))}
    </section>
  );
}

export function CertificateCovered({ facts }: { facts: CertificateFacts }) {
  const t = useExtracted();
  const format = useFormatter();
  const items = facts.kind === "course" ? facts.topics : facts.canDo;

  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="certificate-covered" className="mt-10">
      <h2 className="text-reading flex items-baseline gap-2 font-semibold" id="certificate-covered">
        {facts.kind === "course" ? t("Topics covered") : t("Can do")}
        {facts.kind === "course" && (
          <span className="text-muted-foreground font-mono text-xs font-normal tabular-nums">
            {format.number(items.length)}
          </span>
        )}
      </h2>
      <ul className="mt-3 grid max-w-4xl gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li className="text-reading flex gap-2.5" key={item}>
            <DoneMark className="mt-1" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `note` is the app's line under the button, which it hides from someone who has an account. */
export function CertificateStart({
  facts,
  href,
  note,
}: {
  facts: CertificateFacts;
  href: string;
  note: ReactNode;
}) {
  const t = useExtracted();
  const languageName = useLanguageNameInSentence();

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-section">
          {facts.kind === "course"
            ? t("Learn {course} on Zoonk", { course: facts.title ?? "" })
            : t("Learn {language} on Zoonk", { language: languageName(facts.targetLanguage) })}
        </h2>
        <p className="text-muted-foreground mt-1.5 text-sm">
          {t("A plan of short lessons, starting from what you already know.")}
        </p>
      </div>
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href={href}>
          {t("Start this course")}
        </LearnLink>
        <span className="text-muted-foreground text-compact">{note}</span>
      </div>
    </div>
  );
}
