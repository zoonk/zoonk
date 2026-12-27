import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";

export const societyMoneyRenderers: ActivityRendererMap<"mapExplorer" | "timeline"> = {
  mapExplorer: defineActivityRenderer({
    canvasAnswer: ({ fields }, answer) =>
      fields.target && answer?.kind === "revealed" ? answer : undefined,
    explain: {
      load: () => import("./map-explorer/region-practice").then((module) => module.RegionExplain),
      when: ({ content }) => Boolean(content.fields.target),
    },
    load: () =>
      import("./map-explorer/map-explorer-activity").then((module) => module.MapExplorerActivity),
    practice: () => import("./map-explorer/region-practice").then((module) => module.practice),
    template: "mapExplorer",
  }),
  timeline: defineActivityRenderer({
    explain: {
      load: () => import("./timeline/timeline-explain").then((module) => module.TimelineExplain),
      when: () => true,
    },
    load: () => import("./timeline/timeline-activity").then((module) => module.TimelineActivity),
    template: "timeline",
  }),
};
