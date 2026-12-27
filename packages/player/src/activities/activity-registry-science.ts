import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";

export const scienceRenderers: ActivityRendererMap<"processOrder"> = {
  processOrder: defineActivityRenderer({
    explain: {
      load: () =>
        import("./process-order/process-order-explain").then(
          (module) => module.ProcessOrderExplain,
        ),
      when: ({ content, isCorrect }) => !isCorrect || content.fields.steps.some((step) => step.why),
    },
    load: () =>
      import("./process-order/process-order-activity").then(
        (module) => module.ProcessOrderActivity,
      ),
    template: "processOrder",
  }),
};
