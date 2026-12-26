"use client";

import { useAsked } from "@/components/given/asked-words";
import { type seeWhatsLeft } from "@zoonk/core/teams/required/finish-mine";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { WrittenIn, useWrittenIn } from "./written-in";

type Left = z.output<typeof seeWhatsLeft.output>;

function usePartLabels(): Record<keyof Left["part"]["words"], string> {
  const t = useExtracted();

  return {
    aiTools: t({
      description: "Over the AI tools a company lets its people use.",
      message: "The AI we use",
    }),
    dataOfficer: t({
      description: "Over the name of a company's data protection officer.",
      message: "Who’s in charge of data protection",
    }),
    emergencyPlan: t({
      description: "Over a company's plan for a fire or another emergency.",
      message: "In an emergency",
    }),
    equipment: t({
      description: "Over the protective equipment a company gives its people.",
      message: "The equipment you get",
    }),
    machines: t({ description: "Over the machines a company has.", message: "Our machines" }),
    procedures: t({
      description: "Over a company's own steps for something, such as asking for an eye test.",
      message: "How we do it here",
    }),
    reportingChannel: t({
      description: "Over how somebody reports harassment or another wrong at their company.",
      message: "How to report something",
    }),
    risks: t({
      description: "Over the dangers of the work at a company.",
      message: "What to watch out for",
    }),
    workplaces: t({ description: "Over the places a company works in.", message: "Where we work" }),
  };
}

export function CompanyWordsList({ part: { language, words } }: Pick<Left, "part">) {
  const labels = usePartLabels();

  const said = Object.entries(labels).flatMap(([need, label]) => {
    const line = Object.entries(words).find(([known]) => known === need)?.[1];
    return line ? [{ label, line }] : [];
  });

  return (
    <dl className="flex flex-col gap-4">
      {said.map(({ label, line }) => (
        <div className="flex flex-col gap-0.5" key={label}>
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="wrap-anywhere whitespace-pre-line" lang={language}>
            {line}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function FromCompany({ part }: Pick<Left, "part">) {
  const { companyWords } = useAsked();
  const written = useWrittenIn({ own: null, shown: part });

  return (
    Object.keys(part.words).length > 0 && (
      <section className="flex flex-col gap-4">
        <PageSectionTitle>{companyWords.title}</PageSectionTitle>
        <WrittenIn {...written} />
        <CompanyWordsList part={part} />
      </section>
    )
  );
}
