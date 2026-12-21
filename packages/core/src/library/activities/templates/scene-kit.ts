/* oxlint-disable no-magic-numbers -- Vector paths, angles and control points are the kit artwork. */
import { type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { type SceneDrawing, type SceneFields, type SceneRow } from "../scene-contract";

export const features: Record<SceneFields["things"][number]["item"], number[]> = {
  indicator: [0, 1],
  moon: [0, 1],
  personA: [0, 1],
  personB: [0, 1],
  strip: [0, 16, 32, 48],
  sun: [1],
};

const words: Record<SupportedLocale, string[]> = {
  de: ["Keine", "Reagiert", "Keine Reaktion", "Augen offen", "Augen geschlossen", "Hell", "Dunkel"],
  en: ["None", "Responded", "No response", "Eyes open", "Eyes closed", "Light", "Dark"],
  es: [
    "Ninguno",
    "Respondió",
    "Sin respuesta",
    "Ojos abiertos",
    "Ojos cerrados",
    "Claro",
    "Oscuro",
  ],
  fr: ["Aucun", "A réagi", "Aucune réaction", "Yeux ouverts", "Yeux fermés", "Clair", "Sombre"],
  it: [
    "Nessuno",
    "Ha reagito",
    "Nessuna risposta",
    "Occhi aperti",
    "Occhi chiusi",
    "Chiaro",
    "Scuro",
  ],
  ja: ["なし", "反応あり", "反応なし", "目が開いている", "目が閉じている", "明るい", "暗い"],
  ko: ["없음", "반응 있음", "반응 없음", "눈을 뜸", "눈을 감음", "밝음", "어두움"],
  pl: ["Żadne", "Reakcja", "Brak reakcji", "Oczy otwarte", "Oczy zamknięte", "Jasny", "Ciemny"],
  pt: ["Nenhum", "Respondeu", "Sem resposta", "Olhos abertos", "Olhos fechados", "Claro", "Escuro"],
  tr: [
    "Hiçbiri",
    "Tepki verdi",
    "Tepki yok",
    "Gözler açık",
    "Gözler kapalı",
    "Aydınlık",
    "Karanlık",
  ],
};
export function sceneLabels(language: string) {
  return words[getContentLocale(language) ?? "en"];
}

function layer(path: string, color: string, stroke = 0) {
  return { color, path, stroke };
}

function disc(x: number, y: number, radius: number) {
  return `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0Z`;
}

function portrait(second: boolean, open: boolean) {
  const skin = second ? "#AE7251" : "#E9B58E";
  const ink = second ? "#342626" : "#453732";

  return [
    layer("M57 139Q59 94 88 91L144 80H182L237 92Q265 95 269 139Z", second ? "#6F809B" : "#288982"),
    layer("M135 84Q161 126 191 84", "#DCE5E8", 3),
    layer("M145 72V88Q161 109 181 88V72", skin),
    layer(
      second
        ? "M124 55Q97 34 130 14Q134 0 165 6Q194 0 201 15Q232 22 201 56Z"
        : "M124 55Q111 20 137 12Q136 8 132 5Q147 9 166 5C197 -1 214 21 201 56Z",
      ink,
    ),
    layer(
      `${
        disc(126, 53, 8) + disc(200, 53, 8)
      }M127 42Q127 11 162 14Q201 13 199 44V56Q195 89 163 94Q130 89 127 56Z`,
      skin,
    ),
    layer(
      second
        ? "M125 42L128 16L183 7L201 18V41Q184 36 184 23Q174 35 155 24Q145 32 138 24Z"
        : "M125 42L128 16L183 7L199 27V39L184 21Q173 33 139 26Z",
      ink,
    ),
    layer("M137 41Q143 38 154 40M171 41Q177 38 188 40", ink, 3),
    ...(open
      ? [
          layer(
            "M136 50C136 41 156 41 156 50C156 59 136 59 136 50M170 50C170 41 190 41 190 50C190 59 170 59 170 50",
            "#FFFFFF",
          ),
          layer(disc(146, 50, 5) + disc(180, 50, 5), ink),
          layer(disc(148, 48, 1.6) + disc(182, 48, 1.6), "#FFFFFF"),
        ]
      : [layer("M138 50Q146 56 154 50M172 50Q180 56 188 50", ink, 3)]),
    layer("M163 53l-3 9 5 1m-9 12q7 -2 14 0", "#825338", 2),
    ...[
      "M242 139L244 130L219 120L195 106Q189 103 190 109Q183 105 183 111Q176 110 180 116L185 118Q177 119 183 123L197 129Q184 135 196 135L214 135L224 139Z",
    ].flatMap((path) => [
      layer(path, skin),
      layer(`${path}M190 109L201 114M183 111L198 118M185 118L196 123`, ink, 1),
    ]),
  ];
}

function strip(angle: number, near: boolean, wind: boolean) {
  const rad = (angle * Math.PI) / 180;

  function point(x: number, y: number) {
    return `${(24 + x * Math.cos(rad) + y * Math.sin(rad)).toFixed(2)} ${(12 + y * Math.cos(rad) - x * Math.sin(rad)).toFixed(2)}`;
  }

  const paper = `M${point(-7, 32)}L${point(7, 32)}L${point(7, 65)}L${point(-7, 65)}Z`;
  const rod = near ? 86 : 109;

  return [
    layer("M6 12H42", "ink", 3),
    layer(`M24 12L${point(0, 32)}`, "ink", 1.4),
    layer(paper, "#FFFFFF"),
    layer(paper, "#34343B", 1.6),
    layer(`M${rod} 32V88`, "#008B82", 13),
    layer(`M${rod - 3} 33V79`, "#82D4C6", 2),
    ...(wind ? [layer("M4 41H19Q24 41 22 36M6 48H26Q31 48 29 53", "#6195B1", 2)] : []),
  ];
}

function light(item: string, on: boolean, neutral: boolean) {
  const circle = disc(70, 60, 32);
  const moon = item === "moon";

  const glow = moon ? "#FFF6D9" : "#FFCD64";

  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    return `M${(70 + 39 * Math.cos(a)).toFixed(1)} ${(60 + 39 * Math.sin(a)).toFixed(1)}l${(10 * Math.cos(a)).toFixed(1)} ${(10 * Math.sin(a)).toFixed(1)}`;
  }).join("");

  return [
    layer("M0 0H140V120H0Z", "#182532"),
    layer(circle, neutral || !on ? "#354759" : glow),
    layer(circle, on && !neutral ? "#FFEFCA" : "#889CAF", 2),
    ...(moon ? [layer(disc(60, 50, 8) + disc(83, 63, 4) + disc(71, 78, 5), "#8193A3", 1.5)] : []),
    ...(neutral || !on
      ? []
      : [layer(moon ? disc(70, 60, 40) : rays, moon ? "#B5AC92" : "#FFDA7B", 3)]),
  ];
}

export function drawSceneThing(
  { item, name }: SceneFields["things"][number],
  row: SceneRow,
  index: number,
  neutral: boolean,
  labels = sceneLabels("en"),
): SceneDrawing {
  const value = features[item][row.states[index] ?? 0] ?? 0;

  if (item === "strip") {
    return {
      alt: `${name} · ${value}°`,
      layers: strip(
        value,
        row.positions.endsWith("1"),
        row.positions.startsWith("1") && row.positions.length === 2,
      ),
    };
  }

  if (item === "personA" || item === "personB") {
    return {
      alt: `${name} · ${labels[value ? 3 : 4]}`,
      layers: portrait(item === "personB", Boolean(value)),
    };
  }

  return {
    alt: neutral ? name : `${name} · ${labels[value ? 5 : 6]}`,
    layers: light(item, Boolean(value), neutral),
  };
}
