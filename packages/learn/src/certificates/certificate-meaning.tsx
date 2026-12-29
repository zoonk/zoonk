"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { useExtracted, useFormatter } from "next-intl";
import { DoneMark } from "../_components/status-mark";

function useMeaning(facts: CertificateFacts): string[] {
  const t = useExtracted();
  const nameNote = t("Names aren’t checked against an ID.");

  const tested = facts.testedAt
    ? [
        t({
          description:
            "On a certificate for finishing a level's lessons, when its owner also passed the level's test.",
          message: "And for passing its test alone, with a time limit and no hints.",
        }),
      ]
    : [];

  if (facts.kind === "languageLevel") {
    const cefr = t(
      "Levels are aligned with the CEFR, the Common European Framework of Reference for Languages. This is not an official exam result.",
    );

    return [
      t("For finishing this level, studying at least half of its lessons."),
      ...tested,
      `${cefr} ${nameNote}`,
    ];
  }

  if (facts.school?.isStudents) {
    return [
      t("For finishing every lesson of this course at school."),
      t("A record of completion on Zoonk, not academic credit."),
    ];
  }

  if (facts.school) {
    return [
      t(
        "For finishing every lesson of this course. The study time is what was spent in its lessons, and a page left open counts nothing.",
      ),
      `${t("A record of completion on Zoonk, not academic credit.")} ${nameNote}`,
    ];
  }

  return [
    facts.courseLevel
      ? t("For finishing every lesson and quiz of this level.")
      : t("For finishing every lesson and quiz of this plan."),
    ...tested,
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
