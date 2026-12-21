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

export function layer(path: string, color: string, stroke = 0) {
  return { color, path, stroke };
}

function disc(x: number, y: number, radius: number) {
  return `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0Z`;
}

function portrait(second: boolean, open: boolean) {
  const skin = second ? "#AD7151" : "#E9B58E";
  const ink = second ? "#342626" : "#453732";

  const hand =
    "M216 164L218 153L190 141L179 131L160 122Q154 120 155 126L164 130L150 124Q144 123 146 129L161 136L145 129Q139 128 141 134L158 142L145 136Q139 137 144 142L164 151L157 153Q153 157 159 158L179 158L192 164";

  return [
    layer(
      "M12 17Q38 7 67 14Q120 22 173 14Q202 7 228 17Q220 63 228 110Q199 124 120 120Q41 124 12 110Q20 63 12 17Z",
      "#E4EBF0",
    ),
    layer(
      "M25 37Q49 55 69 54M215 37Q191 55 171 54M30 93Q55 76 73 76M210 93Q185 76 167 76",
      "#CEDBE3",
      2,
    ),
    layer(
      "M14 164Q16 117 45 112L101 101H139L194 112Q223 117 226 164Z",
      second ? "#6F809B" : "#288982",
    ),
    layer("M92 105Q120 148 148 105", "#DCE5E8", 3),
    layer("M102 89V109Q120 130 138 109V89", second ? "#925C43" : "#CF9774"),
    layer(
      second
        ? "M81 65C54 46 77 14 90 17C92 4 116 6 122 9C136 -2 156 11 156 18C175 18 178 59 160 65Z"
        : "M81 65Q68 23 94 16Q93 12 89 9Q104 13 123 9C154 3 171 24 158 65Z",
      ink,
    ),
    layer("M87 57C76 47 76 72 87 72ZM153 57C164 47 164 72 153 72Z", skin),
    layer("M85 48Q85 16 120 17Q155 16 155 48V65C155 86 134 107 120 107C106 107 85 86 85 65Z", skin),
    layer(
      second
        ? "M83 44Q69 23 109 12L154 21L156 43Q144 39 141 27Q131 38 112 28Q101 37 95 30Z"
        : "M83 44L85 20L140 11L156 31V44L141 25Q130 37 96 30Z",
      ink,
    ),
    layer("M94 50Q100 47 111 49M128 50Q134 47 145 49", ink, 2.8),
    ...(open
      ? [
          layer(
            "M93 60C93 51 113 51 113 60C113 69 93 69 93 60M127 60C127 51 147 51 147 60C147 69 127 69 127 60",
            "#FFFFFF",
          ),
          layer(disc(103, 60, 5) + disc(137, 60, 5), ink),
          layer(disc(104.5, 58.5, 1.6) + disc(138.5, 58.5, 1.6), "#FFFFFF"),
        ]
      : [layer("M95 60Q103 66 111 60M129 60Q137 66 145 60", ink, 2.7)]),
    layer("M120 63l-3 10 5 1m-9 12q7 -2 14 0", second ? "#603E35" : "#89614D", 2),
    layer(hand, skin),
    layer(hand, ink, 1),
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
