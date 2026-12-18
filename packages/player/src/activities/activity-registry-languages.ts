import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";

export const languageRenderers: ActivityRendererMap<"patternTable"> = {
  patternTable: defineActivityRenderer({
    load: () =>
      import("./pattern-table/pattern-table-activity").then(
        (module) => module.PatternTableActivity,
      ),
    template: "patternTable",
  }),
};
