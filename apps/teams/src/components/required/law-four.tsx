import { useLawFacts } from "@/components/laws/law-facts";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules, findLawText } from "@zoonk/core/requirements/rules";
import { type OurCourse } from "@zoonk/core/teams/required/read-our-course";
import { ArrowUpRightIcon, ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AllItAsks } from "./all-it-asks";
import { LawSheet } from "./law-sheet";

export type SeenLaw = {
  askIds: readonly string[];
  card: LawCard;
  /** Ours, for which lesson covers what. Null where the company or a person teaches it another way. */
  course: OurCourse | null;
  rules: LawRules;
};

/** The law beside its course: what it says in four short lines, and all the rest behind one press. */
export function LawFour(law: SeenLaw) {
  const t = useExtracted();
  const { card, rules } = law;
  const facts = useLawFacts({ card, rules });
  const text = findLawText(card, rules);

  return (
    <aside className="bg-muted/70 flex h-fit flex-col gap-4 rounded-xl p-6">
      <h2 className="flex items-start gap-3 font-semibold">
        <ScaleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span className="long-words min-w-0 wrap-anywhere">{text?.name}</span>
      </h2>
      <dl className="flex flex-col gap-3.5 text-sm">
        {facts.map(
          ({ icon: Icon, name, text: words }) =>
            words && (
              <div className="flex items-start gap-3" key={name}>
                <dt className="text-muted-foreground flex w-5 shrink-0 justify-center pt-0.5">
                  <Icon aria-hidden="true" className="size-4" />
                  <span className="sr-only">{name}</span>
                </dt>
                <dd className="long-words line-clamp-2 min-w-0 wrap-anywhere first-letter:uppercase">
                  {words}
                </dd>
              </div>
            ),
        )}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t pt-2">
        <LawSheet title={text?.name ?? ""}>
          <AllItAsks {...law} />
        </LawSheet>
        {text && (
          <a
            className="soft-link flex min-h-11 items-center gap-1.5 text-sm font-medium"
            href={text.url}
            rel="noreferrer"
            target="_blank"
          >
            {card.basis === "law"
              ? t({
                  description: "Opens a law's official text, on the government's site.",
                  message: "Read the law",
                })
              : t({
                  description: "Opens an official text that isn't a law, on its author's site.",
                  message: "Read the official text",
                })}
            <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
          </a>
        )}
      </div>
    </aside>
  );
}
