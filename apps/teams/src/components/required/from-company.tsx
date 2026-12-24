import { type seeWhatsLeft } from "@zoonk/core/teams/required/finish-mine";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Left = z.output<typeof seeWhatsLeft.output>;

/** What each thing a company wrote is about, as whoever works there reads it. */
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

/** What only their company can tell them, such as who to call. */
export function FromCompany({ part: { words } }: Pick<Left, "part">) {
  const t = useExtracted();
  const labels = usePartLabels();

  const said = Object.entries(labels).flatMap(([need, label]) => {
    const line = Object.entries(words).find(([known]) => known === need)?.[1];
    return line ? [{ label, line }] : [];
  });

  return (
    said.length > 0 && (
      <section className="flex flex-col gap-4">
        <PageSectionTitle>
          {t({
            description:
              "Over what a company wrote for its people about a course, such as who to tell and where the exits are.",
            message: "From your company",
          })}
        </PageSectionTitle>
        <dl className="flex flex-col gap-4 text-sm">
          {said.map(({ label, line }) => (
            <div className="flex flex-col gap-0.5" key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-line">{line}</dd>
            </div>
          ))}
        </dl>
      </section>
    )
  );
}
