import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";
import { diagramMixUps } from "./labeled-diagram/labeled-diagram-model";

export const scienceRenderers: ActivityRendererMap<
  "combinationGrid" | "labeledDiagram" | "moleculeBuilder" | "processOrder"
> = {
  combinationGrid: defineActivityRenderer({
    load: () =>
      import("./combination-grid/combination-grid-activity").then(
        (module) => module.CombinationGridActivity,
      ),
    template: "combinationGrid",
  }),
  labeledDiagram: defineActivityRenderer({
    explain: {
      load: () =>
        import("./labeled-diagram/labeled-diagram-explain").then(
          (module) => module.LabeledDiagramExplain,
        ),
      when: ({ answer, content }) => diagramMixUps({ answer, fields: content.fields }).length > 0,
    },
    load: () =>
      import("./labeled-diagram/labeled-diagram-activity").then(
        (module) => module.LabeledDiagramActivity,
      ),
    template: "labeledDiagram",
  }),
  moleculeBuilder: defineActivityRenderer({
    explain: {
      load: () =>
        import("./molecule-builder/molecule-builder-explain").then(
          (module) => module.MoleculeBuilderExplain,
        ),
      when: ({ content, isCorrect }) => content.check.kind !== "interaction" || !isCorrect,
    },
    load: () =>
      import("./molecule-builder/molecule-builder-activity").then(
        (module) => module.MoleculeBuilderActivity,
      ),
    template: "moleculeBuilder",
  }),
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
