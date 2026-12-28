import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { startingValues } from "../_utils/formula-model";
import { ActivityModelSliders } from "./activity-model-sliders";
import { SliderHand, THUMB_RADIUS } from "./slider-hand";

type Content = ActivityContentFor<"formulaModel">;
type Fields = Content["fields"];

/** The model's controls, with a hand on the first slider while moving it is the work. */
export function ModelMoves({
  axis,
  axisLabels: { left, right },
  content: { fields, practice },
  controls,
  disabled,
  isWhatIf,
  onChange,
  output,
  showsHand,
  values,
}: Pick<
  React.ComponentProps<typeof ActivityModelSliders>,
  "disabled" | "onChange" | "output" | "values"
> & {
  axis: Fields["variables"][number];
  axisLabels: { left: number; right: number };
  content: Content;
  controls: Fields["variables"];
  isWhatIf: boolean;
  showsHand: boolean;
}) {
  const [first] = controls;

  return (
    <div className="relative">
      <ActivityModelSliders
        baseline={isWhatIf || practice ? undefined : startingValues(fields.variables)}
        disabled={disabled}
        onChange={onChange}
        output={output}
        plot={fields.shapes ? undefined : { left, name: axis.name, right }}
        values={values}
        variables={controls}
      />
      {showsHand && (
        <SliderHand
          control={first}
          inset={first?.name === axis.name ? left : THUMB_RADIUS}
          value={first && values[first.name]}
        />
      )}
    </div>
  );
}
