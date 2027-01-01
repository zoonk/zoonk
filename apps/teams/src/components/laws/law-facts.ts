import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ArchiveIcon, ClockIcon, type LucideIcon, RepeatIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useShortClaims } from "./claim-words";
import { pickClauses } from "./law-rules";

type LawFact = { icon: LucideIcon; name: string; text: string | undefined };

/** What it says of most people. Where a law doesn't say, there's no line here, and its own page tells so. */
export function useLawFacts({ card, rules }: { card: LawCard; rules: LawRules }): LawFact[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const short = useShortClaims();
  const [rule] = rules.groups;
  const group = card.groups.find(({ id }) => id === rule?.id);

  return [
    {
      icon: UsersIcon,
      name: t({
        description: "Read aloud before whom a law asks a training of.",
        message: "Who takes it",
      }),
      text: group && readWords(group.who, locale),
    },
    {
      icon: RepeatIcon,
      name: t({
        description: "How often people take a training a law asks for.",
        message: "How often",
      }),
      text: group && rule && short.again(pickClauses(group.again, rule.again)),
    },
    {
      icon: ClockIcon,
      name: t({
        description: "By which day somebody has to take a training a law asks for.",
        message: "By when",
      }),
      text: group && rule && short.first(pickClauses(group.first, rule.first)),
    },
    {
      icon: ArchiveIcon,
      name: t({
        description: "Over the papers and records a law wants a company to keep of a training.",
        message: "What to keep",
      }),
      text: short.keep(pickClauses(card.proof.keepFor, rules.keepFor)),
    },
  ];
}
