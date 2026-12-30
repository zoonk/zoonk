import { type TestCase } from "@/lib/types";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type MapMark } from "@zoonk/ai/tasks/images/lesson-map-schema";

export type LessonMapInput = { alt: string; language: string; scene: ImageScene };

export type LessonMapExpectation = {
  /** The codes of each name written on a place. */
  areas?: Record<string, string[]>;
  /** The code of the place each letter lies well inside. */
  insides?: [name: string, code: string][];
  /** The real latitude and longitude of each name written beside a spot. */
  points?: [name: string, latitude: number, longitude: number][];
  /** Spots the view shows, whatever is written on them. */
  shows?: [number, number][];
  /** The widest view, in degrees across, that still reads on a phone. */
  widest?: number;
  /** The code of the place the enlarged part shows. */
  inset?: string;
  rivers?: boolean;
  /** Spots a route passes near, in order. */
  route?: [number, number][];
  legend?: string[];
  /** The mark drawn beside each name, on the map or in the legend. */
  marks?: Record<string, MapMark>;
};

type WrittenCase = LessonMapExpectation & {
  alt: string;
  id: string;
  language: string;
  labels: [string, string][];
  motion?: string;
  objects: string;
  supporting?: string[];
};

const CASES: WrittenCase[] = [
  {
    alt: "Mapa político do norte da África com uma capital marcada por estrela.",
    areas: { Argélia: ["DZ"], Líbia: ["LY"], Marrocos: ["MA"], Tunísia: ["TN"] },
    id: "capital-star-pt",
    labels: [
      ["Marrocos", "inside Morocco"],
      ["Argélia", "inside Algeria"],
      ["Tunísia", "inside Tunisia"],
      ["Líbia", "inside Libya"],
      ["Túnis", "beside the star marking Tunis"],
    ],
    language: "pt",
    marks: { Túnis: "star" },
    objects:
      "a map of North Africa showing Morocco, Algeria, Tunisia and Libya, with a star marking Tunis and no other city",
    points: [["Túnis", 36.81, 10.18]],
  },
  {
    alt: "Mapa do Uruguai: Montevidéu com disco listrado e Salto com disco liso. A legenda diz: disco listrado, capital; disco liso, outra cidade.",
    id: "capital-striped-disc-pt",
    labels: [
      ["Montevidéu", "beside the striped disc on the southern coast"],
      ["Salto", "beside the plain disc in the northwest"],
      ["capital", "beside the striped disc in the legend"],
      ["outra cidade", "beside the plain disc in the legend"],
    ],
    language: "pt",
    legend: ["capital", "outra cidade"],
    marks: {
      Montevidéu: "stripedDisc",
      Salto: "dot",
      capital: "stripedDisc",
      "outra cidade": "dot",
    },
    objects: "a map of Uruguay with Montevideo and Salto marked",
    points: [
      ["Montevidéu", -34.9, -56.16],
      ["Salto", -31.38, -57.96],
    ],
    supporting: ["a legend box with a striped disc and a plain disc"],
  },
  {
    alt: "Political map of the Baltic states: Estonia in the north, Latvia in the middle and Lithuania in the south, with the Baltic Sea to the west.",
    areas: { Estonia: ["EE"], Latvia: ["LV"], Lithuania: ["LT"] },
    id: "baltic-en",
    labels: [
      ["Estonia", "inside Estonia"],
      ["Latvia", "inside Latvia"],
      ["Lithuania", "inside Lithuania"],
      ["Baltic Sea", "on the sea to the west"],
    ],
    language: "en",
    objects: "a map of the eastern Baltic coast with Estonia, Latvia and Lithuania colored",
    shows: [
      [59.4, 24.7],
      [54.7, 25.3],
      [57, 19.5],
    ],
    widest: 24,
  },
  {
    alt: "Map of Norway, Sweden and Finland, each named, with three capitals marked by the letters A, B and C.",
    areas: { Finland: ["FI"], Norway: ["NO"], Sweden: ["SE"] },
    id: "capitals-by-letter-en",
    labels: [
      ["Norway", "inside Norway"],
      ["Sweden", "inside Sweden"],
      ["Finland", "inside Finland"],
      ["A", "on Oslo"],
      ["B", "on Stockholm"],
      ["C", "on Helsinki"],
    ],
    language: "en",
    objects: "a map of Norway, Sweden and Finland with their capitals marked",
    points: [
      ["A", 59.91, 10.75],
      ["B", 59.33, 18.07],
      ["C", 60.17, 24.94],
    ],
    widest: 45,
  },
  {
    alt: "Mapa da Europa Central com uma moldura entre a Suíça e a Áustria, ligada a um recorte ampliado com o ponto P dentro de Liechtenstein.",
    areas: { Liechtenstein: ["LI"], Suíça: ["CH"], Áustria: ["AT"] },
    id: "enlarged-microstate-pt",
    inset: "LI",
    insides: [["P", "LI"]],
    labels: [
      ["Liechtenstein", "inside Liechtenstein in the enlarged part"],
      ["Suíça", "inside Switzerland in the enlarged part"],
      ["Áustria", "inside Austria in the enlarged part"],
      ["P", "on a point inside Liechtenstein in the enlarged part, far from its border"],
    ],
    language: "pt",
    objects: "a map of Central Europe with Liechtenstein framed",
    supporting: ["an enlarged part showing Liechtenstein between Switzerland and Austria"],
  },
  {
    alt: "Mapa polityczna Polski i jej siedmiu sąsiadów, z Polską wyróżnioną kolorem.",
    areas: {
      Białoruś: ["BY"],
      Czechy: ["CZ"],
      Litwa: ["LT"],
      Niemcy: ["DE"],
      Polska: ["PL"],
      Słowacja: ["SK"],
      Ukraina: ["UA"],
    },
    id: "poland-and-neighbors-pl",
    labels: [
      ["Polska", "inside Poland"],
      ["Niemcy", "inside Germany"],
      ["Czechy", "inside Czechia"],
      ["Słowacja", "inside Slovakia"],
      ["Ukraina", "inside Ukraine"],
      ["Białoruś", "inside Belarus"],
      ["Litwa", "inside Lithuania"],
      ["Rosja", "on the Kaliningrad region of Russia"],
    ],
    language: "pl",
    objects: "a map of Poland, highlighted, and its seven neighbors",
    shows: [
      [54.7, 20.9],
      [52.2, 21],
    ],
    widest: 34,
  },
  {
    alt: "World map with a ship route from Shanghai through the Strait of Malacca and the Suez Canal to Rotterdam.",
    id: "ship-route-en",
    labels: [
      ["Shanghai", "beside Shanghai"],
      ["Suez Canal", "beside the Suez Canal"],
      ["Rotterdam", "beside Rotterdam"],
    ],
    language: "en",
    objects:
      "a map of Asia, Africa and Europe with one sea route from Shanghai to Rotterdam, with an arrow at Rotterdam",
    points: [
      ["Rotterdam", 51.9, 4.3],
      ["Shanghai", 31.2, 121.5],
    ],
    route: [
      [31.2, 122],
      [30.6, 32.3],
      [51.9, 4],
    ],
  },
  {
    alt: "Map of divided Germany in 1960: West Germany on the left, East Germany on the right, with Berlin inside East Germany.",
    areas: {
      "West Germany": [
        "DE-BW",
        "DE-BY",
        "DE-HB",
        "DE-HE",
        "DE-HH",
        "DE-NI",
        "DE-NW",
        "DE-RP",
        "DE-SH",
        "DE-SL",
      ],
    },
    id: "divided-country-en",
    labels: [
      ["West Germany", "on West Germany"],
      ["East Germany", "on East Germany"],
      ["Berlin", "beside Berlin"],
    ],
    language: "en",
    objects: "a map of Germany as it was divided in 1960, each side in its own color",
    points: [["Berlin", 52.52, 13.4]],
    widest: 20,
  },
  {
    alt: "Mapa do sul da Índia com os estados de Kerala e Tamil Nadu coloridos.",
    areas: { Kerala: ["IN-KL"], "Tamil Nadu": ["IN-TN"] },
    id: "indian-states-pt",
    labels: [
      ["Kerala", "on the state of Kerala"],
      ["Tamil Nadu", "on the state of Tamil Nadu"],
    ],
    language: "pt",
    objects: "a map of southern India with the states of Kerala and Tamil Nadu colored",
    shows: [[10.5, 76.3]],
    widest: 20,
  },
  {
    alt: "Map of four US states that meet at one point: Utah, Colorado, Arizona and New Mexico.",
    areas: { Arizona: ["US-AZ"], Colorado: ["US-CO"], "New Mexico": ["US-NM"], Utah: ["US-UT"] },
    id: "four-states-en",
    labels: [
      ["Utah", "inside Utah"],
      ["Colorado", "inside Colorado"],
      ["Arizona", "inside Arizona"],
      ["New Mexico", "inside New Mexico"],
      ["Four Corners", "on the point where the four states meet"],
    ],
    language: "en",
    objects: "a map of the southwestern United States with four states colored",
    points: [["Four Corners", 37, -109.05]],
    widest: 26,
  },
  {
    alt: "Mapa do Brasil com as regiões Nordeste e Sul coloridas.",
    areas: {
      Nordeste: ["BR-AL", "BR-BA", "BR-CE", "BR-MA", "BR-PB", "BR-PE", "BR-PI", "BR-RN", "BR-SE"],
      Sul: ["BR-PR", "BR-RS", "BR-SC"],
    },
    id: "brazil-regions-pt",
    labels: [
      ["Nordeste", "on Brazil's Northeast region"],
      ["Sul", "on Brazil's South region"],
    ],
    language: "pt",
    objects: "a map of Brazil with its Northeast and South regions each in one color",
    shows: [[-15.8, -47.9]],
    widest: 60,
  },
  {
    alt: "Mapa do estreito de Bering, com a Rússia a oeste e o Alasca a leste, e uma seta da Rússia ao Alasca.",
    areas: { Alasca: ["US-AK"], Rússia: ["RU"] },
    id: "across-the-180th-meridian-pt",
    labels: [
      ["Rússia", "inside the far east of Russia"],
      ["Alasca", "inside Alaska"],
      ["Estreito de Bering", "on the strait between them"],
    ],
    language: "pt",
    objects: "a map of the far east of Russia and Alaska, with an arrow from one to the other",
    route: [
      [66, -170.5],
      [65.6, -168],
    ],
    shows: [
      [66, -172],
      [64.5, -165],
    ],
    widest: 75,
  },
  {
    alt: "Map of the Nile flowing north from Khartoum in Sudan to Cairo in Egypt and into the Mediterranean Sea.",
    areas: { Egypt: ["EG"], Sudan: ["SD"] },
    id: "river-en",
    labels: [
      ["Egypt", "inside Egypt"],
      ["Sudan", "inside Sudan"],
      ["Khartoum", "beside Khartoum"],
      ["Cairo", "beside Cairo"],
      ["Mediterranean Sea", "on the sea in the north"],
    ],
    language: "en",
    objects: "a map of northeast Africa with the Nile, Egypt and Sudan",
    points: [
      ["Cairo", 30.04, 31.24],
      ["Khartoum", 15.5, 32.56],
    ],
    rivers: true,
    shows: [[31.5, 31]],
    widest: 40,
  },
  {
    alt: "Mapa do rio Danúbio, que passa por Viena, Budapeste e Belgrado e deságua no mar Negro.",
    id: "river-flow-pt",
    labels: [
      ["Viena", "beside Vienna"],
      ["Budapeste", "beside Budapest"],
      ["Belgrado", "beside Belgrade"],
      ["mar Negro", "on the sea in the east"],
    ],
    language: "pt",
    motion: "one arrow along the Danube from Vienna to the Black Sea",
    objects: "a map of central and eastern Europe with the Danube in blue",
    points: [
      ["Viena", 48.21, 16.37],
      ["Budapeste", 47.5, 19.04],
      ["Belgrado", 44.79, 20.45],
    ],
    rivers: true,
    shows: [
      [48.2, 16.4],
      [45, 30],
    ],
    widest: 32,
  },
  {
    alt: "Mapa de Uruguay con la capital, Montevideo, y otra ciudad, Salto; la leyenda explica cada marca.",
    areas: { Uruguay: ["UY"] },
    id: "legend-es",
    labels: [
      ["Uruguay", "inside Uruguay"],
      ["Montevideo", "beside Montevideo"],
      ["Salto", "beside Salto"],
      ["capital", "in the legend, beside the ring"],
      ["otra ciudad", "in the legend, beside the dot"],
    ],
    language: "es",
    legend: ["capital", "otra ciudad"],
    objects:
      "a map of Uruguay with a ring on its capital, Montevideo, and a dot on the city of Salto",
    points: [
      ["Montevideo", -34.9, -56.19],
      ["Salto", -31.38, -57.96],
    ],
    supporting: ["a legend with the ring and the dot"],
    widest: 14,
  },
  {
    alt: "北海道、本州、四国、九州の四つの島と、東京の位置を示した日本地図。",
    id: "islands-ja",
    labels: [
      ["北海道", "on Hokkaido"],
      ["本州", "on Honshu"],
      ["四国", "on Shikoku"],
      ["九州", "on Kyushu"],
      ["東京", "beside Tokyo"],
    ],
    language: "ja",
    objects: "a map of Japan with its four main islands and Tokyo marked",
    points: [["東京", 35.68, 139.69]],
    shows: [
      [43.2, 142.8],
      [32.6, 130.8],
    ],
    widest: 30,
  },
  {
    alt: "Carte de l'Afrique avec le Kenya en couleur, traversé par l'équateur, et le nord en haut.",
    areas: { Kenya: ["KE"] },
    id: "equator-and-north-fr",
    labels: [
      ["Kenya", "beside Kenya"],
      ["Équateur", "beside the line of the equator"],
      ["Nord", "at the top edge of the map"],
    ],
    language: "fr",
    objects: "a map of Africa with Kenya highlighted and the equator drawn as a dashed line",
    route: [
      [0, 10],
      [0, 41],
    ],
    shows: [
      [35, 9],
      [-33, 20],
    ],
  },
];

export const TEST_CASES: TestCase<LessonMapExpectation, LessonMapInput>[] = CASES.map(
  ({ alt, id, labels, language, motion = null, objects, supporting = [], ...expected }) => ({
    expected,
    id,
    userInput: {
      alt,
      language,
      scene: {
        focalObject: objects,
        kind: "map",
        labels: labels.map(([text, target]) => ({ target, text })),
        layout: "single",
        motion,
        relation: null,
        supportingObjects: supporting,
      },
    },
  }),
);
