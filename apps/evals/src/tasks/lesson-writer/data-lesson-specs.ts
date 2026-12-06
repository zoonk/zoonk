import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/** A geography lesson whose plan, written from memory, asks for illiteracy figures by region. */
export const REGIONAL_LITERACY_SPEC: LessonSpec = {
  canDo: "Ler num gráfico de barras como a alfabetização muda entre as regiões do Brasil",
  description: "Compare as regiões do Brasil pela parte dos adultos que sabe ler e escrever.",
  estimatedMinutes: 4,
  screens: [
    {
      activityTemplate: null,
      brief:
        "Duas primas trocam mensagens: uma dá aula de reforço para adultos em Teresina e tem fila de espera; a outra, em Curitiba, quase não acha alunos. Por que a procura é tão diferente?",
      kind: "hook",
      skills: [],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Mostre num gráfico de barras a taxa de analfabetismo das pessoas de 15 anos ou mais nas cinco regiões em 2022: Nordeste 11,7%, Norte 6,4%, Centro-Oeste 3,8%, Sudeste 2,9% e Sul 2,9%. O Nordeste fica muito atrás.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "chart",
    },
    {
      activityTemplate: null,
      brief:
        "No mesmo gráfico, pergunte qual região tem a menor parte de adultos que sabem ler. Resposta: Nordeste. Errada tentadora: Norte, por ser a região com menos gente.",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "chart",
    },
    {
      activityTemplate: null,
      brief:
        "Explique que a diferença vem de décadas de menos escolas no interior e de adultos que nunca estudaram: por isso pesa mais entre os mais velhos.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Uma prefeitura do Nordeste quer abrir turmas de alfabetização de adultos. Pergunte o que o gráfico mostra que justifica a prioridade. Errada tentadora: que no Nordeste ninguém sabe ler.",
      kind: "application",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
  ],
  skills: [
    {
      description:
        "Ler num gráfico de barras qual região tem a maior e a menor taxa e o tamanho da diferença.",
      example: "A barra mais baixa mostra a região onde menos adultos sabem ler.",
      hard: false,
      name: "Comparar regiões num gráfico de barras",
      topic: "Desigualdades regionais",
      useCase: "Entender uma notícia sobre educação no Brasil.",
    },
  ],
  title: "A alfabetização nas regiões do Brasil",
};
