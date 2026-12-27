import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";

export const societyMoneyRenderers: ActivityRendererMap<
  "causeEffectChain" | "lineCrossing" | "mapExplorer" | "sourceComparison" | "timeline"
> = {
  causeEffectChain: defineActivityRenderer({
    explain: {
      load: () =>
        import("./cause-effect-chain/cause-effect-chain-explain").then(
          (module) => module.CauseEffectChainExplain,
        ),
      when: ({ content }) => content.check.kind === "interaction",
    },
    load: () =>
      import("./cause-effect-chain/cause-effect-chain-activity").then(
        (module) => module.CauseEffectChainActivity,
      ),
    template: "causeEffectChain",
  }),
  lineCrossing: defineActivityRenderer({
    badge: "moveLine",
    explain: {
      load: () =>
        import("./line-crossing/line-crossing-explain").then(
          (module) => module.LineCrossingExplain,
        ),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () =>
      import("./line-crossing/line-crossing-activity").then(
        (module) => module.LineCrossingActivity,
      ),
    template: "lineCrossing",
  }),
  mapExplorer: defineActivityRenderer({
    canvasAnswer: ({ fields }, answer) =>
      fields.target && answer?.kind === "revealed" ? answer : undefined,
    explain: {
      load: () => import("./map-explorer/region-practice").then((module) => module.RegionExplain),
      when: ({ content, isCorrect }) =>
        content.fields.target !== undefined &&
        (!isCorrect || content.fields.target.legend !== undefined),
    },
    load: () =>
      import("./map-explorer/map-explorer-activity").then((module) => module.MapExplorerActivity),
    practice: () => import("./map-explorer/region-practice").then((module) => module.practice),
    template: "mapExplorer",
  }),
  sourceComparison: defineActivityRenderer({
    load: () =>
      import("./source-comparison/source-comparison-activity").then(
        (module) => module.SourceComparisonActivity,
      ),
    template: "sourceComparison",
  }),
  timeline: defineActivityRenderer({
    explain: {
      load: () => import("./timeline/timeline-explain").then((module) => module.TimelineExplain),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () => import("./timeline/timeline-activity").then((module) => module.TimelineActivity),
    template: "timeline",
  }),
};
