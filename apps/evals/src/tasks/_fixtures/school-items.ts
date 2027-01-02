import { type OfficialItem } from "@zoonk/ai/tasks/_utils/lesson-curriculum";

/** Word for word: Brazil's BNCC and its computing annex, and the Common Core State Standards. */
export const SCHOOL_ITEMS = {
  dataSummary: {
    code: "6.SP.B.5",
    examples: null,
    explanation: null,
    text: "Summarize numerical data sets in relation to their context, such as by: a. Reporting the number of observations. b. Describing the nature of the attribute under investigation, including how it was measured and its units of measurement. c. Giving quantitative measures of center (median and/or mean) and variability (interquartile range and/or mean absolute deviation), as well as describing any overall pattern and any striking deviations from the overall pattern with reference to the context in which the data were gathered. d. Relating the choice of measures of center and variability to the shape of the data distribution and the context in which the data were gathered.",
  },
  fractions: {
    code: "EF06MA07",
    examples: null,
    explanation: null,
    text: "Compreender, comparar e ordenar frações associadas às ideias de partes de inteiros e resultado de divisão, identificando frações equivalentes.",
  },
  machines: {
    code: "EF07CI01",
    examples: null,
    explanation: null,
    text: "Discutir a aplicação, ao longo da história, das máquinas simples e propor soluções e invenções para a realização de tarefas mecânicas cotidianas.",
  },
  parallels: {
    code: "EF06MA22",
    examples: null,
    explanation: null,
    text: "Utilizar instrumentos, como réguas e esquadros, ou softwares para representações de retas paralelas e perpendiculares e construção de quadriláteros, entre outros.",
  },
  percent: {
    code: "6.RP.A.3.c",
    examples: null,
    explanation: null,
    text: "Find a percent of a quantity as a rate per 100 (e.g., 30% of a quantity means 30/100 times the quantity); solve problems involving finding the whole, given a part and the percent.",
  },
  sharing: {
    code: "EF03CO09",
    examples: null,
    explanation:
      "A proposta nesta habilidade é que o aluno possa identificar alguns dos principais impactos de compartilhar informações pessoais com colegas ou pessoas em meio digital, como por exemplo endereço, nomes das pessoas da família, onde estuda, onde mora.",
    text: "Reconhecer o potencial impacto do compartilhamento de informações pessoais ou de seus pares em meio digital.",
  },
  trueFalse: {
    code: "EF03CO01",
    examples:
      "Cinco é maior que seis. (Falso) Cinco NÃO é maior que seis. (Verdadeiro) A raiz é uma das partes de uma planta. (Verdadeiro) A raiz NÃO é uma das partes de uma planta. (Falso)",
    explanation:
      "O valor de uma sentença lógica pode ser modificado usando a operação de negação, indicada por termos como NÃO e NÃO É VERDADE QUE.",
    text: "Associar os valores 'verdadeiro' e 'falso' a sentenças lógicas que dizem respeito a situações do dia a dia, fazendo uso de termos que indicam negação.",
  },
} as const satisfies Record<string, OfficialItem>;

export const BRAZIL_GRADE_3 = {
  country: "BR",
  grade: "3º ano",
  language: "pt",
  stage: "children",
  subject: "Computação",
} as const;

export const BRAZIL_GRADE_6 = {
  country: "BR",
  grade: "6º ano",
  language: "pt",
  stage: "youngTeens",
  subject: "Matemática",
} as const;

export const US_GRADE_6 = {
  country: "US",
  grade: "Grade 6",
  language: "en",
  stage: "youngTeens",
  subject: "Math",
} as const;
