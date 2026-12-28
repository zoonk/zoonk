import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";

export const scienceRenderers: ActivityRendererMap<"processOrder"> = {
  processOrder: defineActivityRenderer({
    load: () =>
      import("./process-order/process-order-activity").then(
        (module) => module.ProcessOrderActivity,
      ),
    template: "processOrder",
  }),
};
