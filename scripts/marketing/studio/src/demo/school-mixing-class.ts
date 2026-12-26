import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { useExtracted } from "next-intl";

/** A class on ratios, mixed by hand: what a teacher reads on its page before opening any step. */
export function useMixingClass(): PlanContent {
  const t = useExtracted("schoolDemo");
  const nothing = { board: null, say: null, watch: "" };
  const question = { board: null, figure: null, options: [], parts: [], question: "" };

  const exercise: PlanContent["worksheet"]["exercises"][number] = {
    answer: "",
    figure: null,
    items: [],
    parts: [],
    room: "none",
    text: "",
    watch: null,
  };

  return {
    atHome: null,
    check: Array.from({ length: 5 }, () => question),
    icons: [],
    minutes: 50,
    plan: {
      activity: {
        answer: "",
        groupSize: 2,
        groups: "",
        prepare: null,
        question: "",
        safety: null,
        steps: [],
        title: t("Mix it by hand"),
        trouble: "",
      },
      ahead: "",
      behind: "",
      bring: [],
      goal: "",
      mistakes: [],
      rooms: { projector: [], tablets: [] },
      steps: [
        {
          ...nothing,
          do: t("Two mixes on the board. Which one is greener?"),
          kind: "start",
          minutes: 5,
          title: t("Which green is this?"),
        },
        {
          ...nothing,
          do: t("In pairs, build three mixes that make the same green."),
          kind: "activity",
          minutes: 20,
          title: t("Mix it by hand"),
        },
        {
          ...nothing,
          do: t("Put every pair’s mixes in one table and find the rule."),
          kind: "discuss",
          minutes: 15,
          title: t("One table for all"),
        },
        {
          ...nothing,
          do: t("Five questions, alone."),
          kind: "check",
          minutes: 10,
          title: t("What stayed"),
        },
      ],
      title: t("Paint that matches"),
    },
    sources: [],
    worksheet: {
      exercises: Array.from({ length: 6 }, () => exercise),
      title: t("Which mixes match?"),
    },
  };
}
