import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { type InterestKind, InterestList } from "@zoonk/ui/patterns/person-page/interests";
import { useExtracted } from "next-intl";

// copied-on-purpose: this app takes nothing from the learner's packages, so its pages stay small.
function useKindNames(): Record<InterestKind, string> {
  const t = useExtracted("interestKinds");

  return {
    do: t({
      description: "[do-interest] A kind of interest: things somebody does.",
      message: "Do",
    }),
    listen: t({
      description: "[listen-interest] A kind of interest: music and podcasts.",
      message: "Listen",
    }),
    play: t({
      description: "[play-interest] A kind of interest: games, sports and instruments.",
      message: "Play",
    }),
    read: t({ description: "[read-interest] A kind of interest: books.", message: "Read" }),
    use: t({
      description: "[use-interest] A kind of interest: tools and products somebody uses.",
      message: "Use",
    }),
    watch: t({
      description: "[watch-interest] A kind of interest: films and shows.",
      message: "Watch",
    }),
  };
}

export function Interests({ person }: { person: PublicPerson }) {
  const t = useExtracted();
  const names = useKindNames();

  // copied-on-purpose: this app takes nothing from the learner's packages, so its pages stay small.
  return (
    <InterestList
      interests={person.interests.map(({ id, line, product, title, verb }) => ({
        id,
        kind: verb,
        line: line ?? product?.name,
        title,
      }))}
      names={{
        ...names,
        all: t({
          description: "[catalog-filter] A filter's first choice: interests of every kind.",
          message: "All",
        }),
        legend: t({
          description: "A tab on somebody's page: what they like to read, watch, listen to and do.",
          message: "Interests",
        }),
      }}
    />
  );
}
