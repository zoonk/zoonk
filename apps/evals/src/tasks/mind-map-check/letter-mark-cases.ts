import { type TestCase } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type MindMapCheckExpected, type MindMapCheckInput, type PictureError } from "./test-cases";

/** The public Mind maps page's example outlines (Main's `examples/mind-maps/outlines.json`). */
const PL_ATOM: MindMapStructure = {
  branches: [
    {
      drawing: "a small grid of floor tiles",
      explanation: "Atom to maleńka cegiełka materii.",
      points: ["Tusz składa się z atomów.", "Jak płytki tworzące podłogę."],
      title: "Maleńkie cegiełki",
    },
    {
      drawing: "a wooden ruler",
      explanation: "Około 2 milionów atomów mieści się wszerz kropki.",
      points: ["Liczymy jeden rząd, nie wszystkie atomy.", "Szersze znaki mają więcej atomów."],
      title: "Liczenie wszerz",
    },
    {
      drawing: "a magnifying glass",
      explanation: "Powiększ atom do rozmiaru ziarnka piasku.",
      points: ["Kropka staje się szeroka jak miasto.", "Ten sam zoom dla obu, by porównać."],
      title: "Wyobrażony zoom",
    },
    {
      drawing: "a small speck of dust",
      explanation: "Nawet widoczna drobinka ma wiele atomów.",
      points: ["Sam atom jest za mały, by go zobaczyć.", "Kropka ma około 0,2 mm."],
      title: "Widoczne drobinki",
    },
  ],
  centralIdea: "Atomy są o wiele za małe, by je zobaczyć, a jednak tworzą tusz, który czytamy.",
  comparison: {
    columns: [
      { name: "Atom", points: ["Za mały, by go zobaczyć", "Ziarnko piasku w zoomie"] },
      { name: "Drukowana kropka", points: ["Około 0,2 mm", "Miasto w zoomie"] },
    ],
    title: "Atom i drukowana kropka",
  },
  summary: "Atomy to maleńkie cegiełki, miliony wszerz jednej kropki.",
  title: "Jak mały jest atom?",
};

const PL_PERCENT: MindMapStructure = {
  branches: [
    {
      drawing: "two stacks of coins, one taller",
      explanation: "Odejmij starą wartość od nowej.",
      points: ["Z 40 do 50 to zmiana o 10."],
      title: "Znajdź zmianę",
    },
    {
      drawing: "a pie cut in four with one slice shaded",
      explanation: "Porównaj zmianę ze starą wartością.",
      points: ["10 ÷ 40 = 0,25", "0,25 = 25%"],
      title: "Podziel przez początek",
    },
    {
      drawing: "one arrow pointing up and one pointing down",
      explanation: "Wzrost jest dodatni, a spadek ujemny.",
      points: ["Z 50 do 40 to −20%"],
      title: "W górę czy w dół",
    },
    {
      drawing: "two linked chain rings",
      explanation: "Każdą zmianę licz od nowej wartości.",
      points: ["+10%, a potem −10% daje 99%"],
      title: "Kolejne zmiany się mnożą",
    },
  ],
  centralIdea: "Zmiana procentowa porównuje zmianę z wartością początkową.",
  comparison: {
    columns: [
      { name: "Wzrost", points: ["Nowa jest większa", "× 1,1 dla +10%"] },
      { name: "Spadek", points: ["Nowa jest mniejsza", "× 0,9 dla −10%"] },
    ],
    title: "Wzrost i spadek",
  },
  summary: "Zmiana podzielona przez wartość początkową, razy 100.",
  title: "Zmiana procentowa",
};

const TR_PERCENT: MindMapStructure = {
  branches: [
    {
      drawing: "two stacks of coins, one taller",
      explanation: "Eski değeri yeni değerden çıkar.",
      points: ["40'tan 50'ye değişim 10'dur."],
      title: "Değişimi bul",
    },
    {
      drawing: "a pie cut in four with one slice shaded",
      explanation: "Değişimi eski değerle karşılaştır.",
      points: ["10 ÷ 40 = 0,25", "0,25 = %25"],
      title: "Başlangıca böl",
    },
    {
      drawing: "one arrow pointing up and one pointing down",
      explanation: "Artış pozitif, düşüş negatiftir.",
      points: ["50'den 40'a %−20'dir"],
      title: "Artış mı, düşüş mü",
    },
    {
      drawing: "two linked chain rings",
      explanation: "Her değişimi yeni değere uygula.",
      points: ["%+10 sonra %−10, %99 bırakır"],
      title: "Art arda değişimler çarpılır",
    },
  ],
  centralIdea: "Yüzde değişim, değişimi başlangıç değeriyle karşılaştırır.",
  comparison: {
    columns: [
      { name: "Artış", points: ["Yeni değer büyük", "%+10 için × 1,1"] },
      { name: "Düşüş", points: ["Yeni değer küçük", "%−10 için × 0,9"] },
    ],
    title: "Artış ve düşüş",
  },
  summary: "Değişim, başlangıç değerine bölünüp 100 ile çarpılır.",
  title: "Yüzde değişim",
};

type MarkCase = {
  errors: PictureError[];
  unsure?: string[];
  id: string;
  language: string;
  structure: MindMapStructure;
};

/**
 * Wrong marks on letters (a missing tail, dot or stroke, an added one), which a fluent reader's
 * eye corrects. Production's image model drew each picture on 16 Dec 2026, the planted ones from a
 * copy of the outline with single letters changed, and each was then read letter by letter at
 * nearly three times its size. A case lists what its picture letters: the model fixed some
 * planted words and got others wrong by itself ('Sano', 'Samb', 'porównuję', 'bül'). No model read
 * 'Kazdą' as written (16 Dec 2026): that case stays as the failure it is.
 */
const MARK_CASES: MarkCase[] = [
  {
    errors: [
      { right: "Maleńkie", shown: "Waleńkie", within: "1. Maleńkie cegiełki" },
      { right: "cegiełka", shown: "cegięłka" },
      { right: "dla", shown: "dła" },
      { right: "Sam", shown: "Sano", within: "Sam atom jest za mały" },
    ],
    id: "flare-planted-pl-atom-letters",
    language: "pl",
    structure: PL_ATOM,
    unsure: ["mięści"],
  },
  {
    errors: [
      { right: "rząd", shown: "rzad" },
      { right: "więcej", shown: "wiecej" },
      { right: "piasku", shown: "piąsku", within: "Powiększ atom do rozmiaru" },
      { right: "Sam", shown: "Samb", within: "Sam atom jest za mały" },
    ],
    id: "flare-planted-pl-atom-marks",
    language: "pl",
    structure: PL_ATOM,
  },
  {
    errors: [{ right: "Każdą", shown: "Kazdą" }],
    id: "flare-planted-pl-percent-dot",
    language: "pl",
    structure: PL_PERCENT,
  },
  {
    errors: [
      { right: "początek", shown: "poczatek", within: "2. Podziel przez początek" },
      { right: "spadek", shown: "spądek", within: "Wzrost jest dodatni" },
    ],
    id: "flare-planted-pl-percent-marks",
    language: "pl",
    structure: PL_PERCENT,
  },
  {
    errors: [{ right: "porównuje", shown: "porównuję" }],
    id: "flare-pl-percent",
    language: "pl",
    structure: PL_PERCENT,
  },
  { errors: [], id: "flare-pl-atom", language: "pl", structure: PL_ATOM },
  {
    errors: [{ right: "böl", shown: "bül" }],
    id: "flare-tr-percent",
    language: "tr",
    structure: TR_PERCENT,
  },
];

export const LETTER_MARK_CASES: TestCase<MindMapCheckExpected, MindMapCheckInput>[] =
  MARK_CASES.map(({ errors, id, language, structure, unsure }) => ({
    expected: { errors, unsure },
    id,
    language,
    userInput: { imageFile: `${id}.webp`, language, structure },
  }));
