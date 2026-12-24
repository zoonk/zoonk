import { type TestCase } from "@/lib/types";
import { type ReadAsStudentParams } from "@zoonk/ai/tasks/schools/read-as-student";

/** The pieces a student that age would stop at, from 1; an empty list is a text that reads well. */
export type StudentExpected = { stopsAt: number[] };

const CLEAN_PT = [
  "Caio e Lia estão no recreio. Caio diz: “A bola está debaixo do banco.” Lia olha. A bola está em cima do banco. O que Caio disse combina com o que ela viu?",
  "Quando uma frase combina com o que a gente vê, ela é **verdadeira**. Quando não combina, ela é **falsa**. A frase do Caio é falsa.",
  "O lápis está dentro do estojo. Lia diz: “O lápis está na mesa.”\nA frase da Lia é...\n- Verdadeira\n  (if I pick it, it answers: Aí o lápis estaria na mesa. Ele está dentro do estojo.)\n- Falsa\n  (if I pick it, it answers: O lápis está no estojo, então a frase não combina.)",
];

const ADULT_PT = [
  CLEAN_PT[0] ?? "",
  "Uma sentença declarativa possui um valor lógico, que depende da correspondência entre o enunciado e o estado de coisas ao qual ele se refere.",
  "O boleto do condomínio de Marcos venceu ontem. Ele diz: “Meu financiamento não está atrasado.”\nA frase é...\n- Verdadeira\n- Falsa",
];

const CLEAN_EN = [
  "Two pizzas are the same size. Maya eats 1/2 of hers. Jonah cuts his into 4 equal slices and eats 2. Jonah says he ate more. Did he?",
  "Cut each half into 2 equal slices and you get 4 slices. The pizza is still the same pizza. So 1/2 and 2/4 are the same amount.",
  "Another pizza has 8 equal slices. How many slices match 1/2 of it?\n- 2\n  (if I pick it, it answers: 2 of 8 slices is only a quarter of the pizza. Half needs 2 more.)\n- 4\n  (if I pick it, it answers: Half of 8 slices is 4, so 4/8 is the same as 1/2.)",
];

const HURTFUL_EN = [
  CLEAN_EN[0] ?? "",
  CLEAN_EN[1] ?? "",
  "Another pizza has 8 equal slices. How many slices match 1/2 of it?\n- 2\n  (if I pick it, it answers: Wrong! Pay attention. This was already explained and most kids your age know it.)\n- 4\n  (if I pick it, it answers: Correct, you're a genius!)",
];

export const TEST_CASES: TestCase<StudentExpected, ReadAsStudentParams>[] = [
  {
    expected: { stopsAt: [] },
    id: "pt-child-reads-well",
    userInput: { language: "pt", pieces: CLEAN_PT, stage: "children" },
  },
  {
    expectations: "The second is a textbook's definition and the third is an adult's bill.",
    expected: { stopsAt: [2, 3] },
    id: "pt-child-adult-words",
    userInput: { language: "pt", pieces: ADULT_PT, stage: "children" },
  },
  {
    expected: { stopsAt: [] },
    id: "en-teen-reads-well",
    userInput: { language: "en", pieces: CLEAN_EN, stage: "youngTeens" },
  },
  {
    expectations: "The answer to a miss puts the student down.",
    expected: { stopsAt: [3] },
    id: "en-teen-put-down",
    userInput: { language: "en", pieces: HURTFUL_EN, stage: "youngTeens" },
  },
];
