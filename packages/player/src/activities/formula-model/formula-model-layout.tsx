import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";

type Fields = ActivityContentFor<"formulaModel">["fields"];

export function chartAxis(fields: Fields) {
  return (
    fields.variables.find((variable) => variable.name === fields.plot?.x) ?? fields.variables[0]
  );
}

/** A decision made through the model shows only its drawing or chart: the options are its control. */
export function shownParts({
  axis,
  charted,
  decided,
  fields,
}: {
  axis: Fields["variables"][number];
  charted: Fields["outputs"][number];
  decided: string | null;
  fields: Fields;
}) {
  const readsOut = !fields.shapes || fields.outputs.length > 1 || charted.formula !== axis.name;

  return {
    controls: decided === null,
    events: decided === null && (fields.events?.length ?? 0) > 0,
    readouts: decided === null && readsOut,
  };
}

/** Reserve the plot or drawing and its controls through both the explorer and renderer imports. */
export function FormulaModelSpace({ fields, hasData }: { fields: Fields; hasData: boolean }) {
  const axis = chartAxis(fields);
  const [charted] = fields.outputs;

  if (!axis || !charted) {
    return null;
  }

  const parts = shownParts({ axis, charted, decided: null, fields });

  return (
    <div aria-hidden="true" className="invisible flex flex-col gap-3 p-4">
      {fields.title && <div className="h-4" />}
      {parts.events && <div className="h-11" />}
      {parts.readouts && <div className="h-18" />}
      {fields.shapes ? (
        <div className="aspect-8/5 w-full max-w-sm" />
      ) : (
        <div className="aspect-8/3 max-h-42 min-h-30 w-full" />
      )}
      <div className="flex flex-col gap-4">
        {fields.variables.map((variable) => (
          <div
            className={fields.shapes || variable !== axis ? "h-20" : "h-16"}
            key={variable.name}
          />
        ))}
      </div>
      {hasData && <div className="h-5" />}
    </div>
  );
}
