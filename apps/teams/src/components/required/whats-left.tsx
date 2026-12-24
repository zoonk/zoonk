import { getCompanyPath } from "@/lib/company-paths";
import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Requirement } from "./part-words";

export type WhatsLeft = NonNullable<Requirement["missing"][number]["left"]>;

/** What's left for somebody, said the same on every page and in the file an inspector gets. */
export function useWhatsLeftWords(): Record<WhatsLeft, string> {
  const t = useExtracted();

  const signature = t({
    description:
      "Beside somebody who finished a training but for their signature, or before the names of several.",
    message: "Signature left",
  });

  return {
    lessons: t({
      description:
        "Beside somebody a person taught in a room, who still has the course's lessons to do on a screen, or before the names of several.",
      message: "Taught in person. Lessons left",
    }),
    practice: t({
      description:
        "Beside somebody a person taught in a room, who still has to practice a conversation, or before the names of several.",
      message: "Taught in person. Practice left",
    }),
    sheet: signature,
    signature,
  };
}

type Missing = InspectorFile["trainings"][number]["missing"];

/** Whoever has something said of them, together under the same words, and whoever is simply missing. */
export function useMissingGroups(missing: Missing) {
  const t = useExtracted();
  const words = useWhatsLeftWords();
  const waiting = missing.filter(({ excused }) => !excused);
  const groups = Map.groupBy(waiting, ({ left }) => left && words[left]);

  const toLeft = (what: string, people: Missing) => ({
    label: t({
      description:
        "What some people still have to do in a training, and how many they are. {what} is such as 'Signature left'.",
      message: "{what}, {count, number}",
      values: { count: people.length, what },
    }),
    people,
  });

  return {
    excused: missing.filter(({ excused }) => excused),
    left: [...groups].flatMap(([what, people]) => (what ? [toLeft(what, people)] : [])),
    nothingYet: groups.get(null) ?? [],
  };
}

/** The certificates signed by hand, ready to print. */
export function PrintSheets({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={getCompanyPath(company, `/sheets/${trainingId}`)}
    >
      <PrinterIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "A button. Opens certificates to print and sign by hand.",
        message: "Print them",
      })}
    </LearnLink>
  );
}
