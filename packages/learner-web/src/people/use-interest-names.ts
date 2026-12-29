import { type InterestKind } from "@zoonk/ui/patterns/person-page/interests";
import { useExtracted } from "next-intl";

export function useInterestNames(): Record<InterestKind, string> {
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
