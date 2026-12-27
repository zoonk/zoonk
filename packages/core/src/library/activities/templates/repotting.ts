/* oxlint-disable no-magic-numbers -- Vector artwork in the model's 320 by 200 canvas. */
import { z } from "zod";
import { explanationSchema } from "../../steps/contract/content-schemas";
import { layer } from "../vector-layer";
import { type FormulaModelFields as Fields } from "./formula-model";

export const repottingSchema = z.strictObject({
  above: z
    .array(explanationSchema)
    .min(2)
    .describe("Second control: one description per stop, from min to max."),
  alt: explanationSchema,
  below: z
    .array(explanationSchema)
    .min(2)
    .describe("Soil beneath: one description per stop, from min to max."),
  fill: z.enum(["over", "filled", "around"]),
  potDepth: z.number().positive(),
  rootHeight: z.number().positive(),
});
type Pot = z.output<typeof repottingSchema>;
type Part = Extract<NonNullable<Fields["shapes"]>["items"][number], { kind: "part" }>;

function dimensions(pot: Pot, variables: Fields["variables"]) {
  const [base, fill] = variables;

  if (!base || !fill) {
    return;
  }

  const top =
    pot.fill === "around" ? Math.max(pot.rootHeight, fill.max) : pot.rootHeight + fill.max;

  const unit = Math.min(
    120 / pot.potDepth,
    120 / (base.max + pot.rootHeight),
    176 / (base.max + top),
  );

  const height = unit * pot.rootHeight;
  return { base, fill, height, unit, y: `184-${height}-${unit}*${base.name}` };
}

export function contactY({ setup, variables }: Fields) {
  return setup?.repotting ? dimensions(setup.repotting, variables)?.y : setup?.y;
}

function potLayers(depth: number) {
  const rim = 184 - depth;
  const shell = `M69 ${rim}V190H99V184H76V${rim}ZM109 184V190H155V184ZM165 184V190H211V184ZM221 184V190H251V${rim}H244V184Z`;
  const lip = `M62 ${rim}h14v9H62ZM244 ${rim}h14v9H244Z`;

  return [
    layer(shell, "#DDDDDD"),
    layer(shell, "ink", 2),
    layer(lip, "#C6C6C6"),
    layer(lip, "ink", 2),
  ];
}

function soil(width: number, height: number) {
  if (height <= 0) {
    return [];
  }

  const left = 160 - width / 2;
  const flecks = ["", ""];

  for (let row = 0; row * 6 + 3 < height; row += 1) {
    for (let x = left + 4 + (row % 2) * 4; x < left + width - 3; x += 11) {
      const i = (row + x) % 2;
      const y = -(row * 6 + 3);
      flecks[i] += `M${x} ${y}l2 ${((x + row) % 3) - 1}`;
    }
  }

  return [
    layer(`M${left} 0h${width}v-${height}h-${width}Z`, "#C39B73"),
    ...flecks.flatMap((path, i) => (path ? [layer(path, i ? "#89623F" : "#F4D3AA", 2)] : [])),
  ];
}

function rootBall(height: number) {
  const ball = `M118 0H202Q204 0 204 2V${height - 2}Q204 ${height} 202 ${height}H118Q116 ${height} 116 ${height - 2}V2Q116 0 118 0Z`;

  const roots =
    "M160 1Q150 6 152 18Q154 30 145 42L148 52M152 18L143 23L139 31M160 1Q133 5 132 21L124 36L128 51M132 21L135 37L132 44M160 1Q163 15 174 19L182 36L178 49M174 19L172 32L166 41L167 53M160 1L187 12L194 30L192 49M187 12L185 21M158 3L163 26L160 34";

  return [
    layer(ball, "#745540"),
    layer(ball, "#593E2C", 2),
    layer(
      roots.replaceAll(
        /(?<x>\d+) (?<y>\d+)/gu,
        (_, x: string, vertical: string) => `${x} ${Math.round((Number(vertical) * height) / 60)}`,
      ),
      "#EAD5B8",
      1.6,
    ),
  ];
}

const leaves =
  "M160 0Q137 -58 101 -12Q135 -47 160 0M160 0Q146 -46 111 -46Q143 -43 160 0M160 0Q152 -73 128 -37Q148 -59 160 0M160 0Q154 -53 165 -57Q160 -41 160 0M160 0Q175 -78 193 -38Q175 -63 160 0M160 0Q185 -54 218 -13Q186 -41 160 0M160 0Q185 -38 209 -50Q174 -42 160 0";

function part(partName: Part["part"], y: string, layers: Part["layers"]): Part {
  return { kind: "part", layers, part: partName, x: "0", y };
}

export function drawRepotting(fields: Fields): Fields {
  const pot = fields.setup?.repotting;
  const size = pot && dimensions(pot, fields.variables);

  if (!pot || !size) {
    return fields;
  }

  const { base, fill, unit, height, y } = size;
  const bottom = `184-${unit}*${base.name}`;

  const items: Part[] = [
    ...pot.below.map((description, i) => ({
      ...part("soilBelow", "184", soil(168, (base.min + i) * unit)),
      description,
      when: { name: base.name, values: [base.min + i] },
    })),
    ...pot.above.map((description, i) => {
      const amount = (fill.min + i) * unit;
      const around = { around: amount, filled: height + amount, over: 0 }[pot.fill];

      return {
        ...part("soilAround", bottom, soil(168, around)),
        description,
        when: { name: fill.name, values: [fill.min + i] },
      };
    }),
    part("rootBall", y, rootBall(height)),
    part("crown", y, [layer(leaves, "#008C80"), layer(leaves, "#008C80", 1.5)]),
    ...pot.above.flatMap((_, i) => {
      const extra = (fill.min + i) * unit - (pot.fill === "around" ? height : 0);

      return extra > 0
        ? [
            {
              ...part("soilAround", y, soil(88, extra)),
              opacity: "0.8",
              when: { name: fill.name, values: [fill.min + i] },
            },
          ]
        : [];
    }),
    part("pot", "0", potLayers(pot.potDepth * unit)),
  ];

  return { ...fields, setup: { y }, shapes: { alt: pot.alt, items } };
}
