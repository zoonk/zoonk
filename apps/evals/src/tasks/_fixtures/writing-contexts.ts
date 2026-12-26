import { type WritingTaskContext } from "@zoonk/ai/tasks/schools/format-writing-task";
import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { listRubricPoints } from "@zoonk/core/schools/writing/rubrics";

/** What each kind is read for at an age, as production sends it. */
function toReadFor({
  age,
  language,
}: {
  age: number;
  language: string;
}): WritingTaskContext["readFor"] {
  return WRITING_KINDS.map((kind) => ({
    kind,
    points: listRubricPoints({ age, kind }).map(({ criterion, description }) => ({
      criterion: criterion[language] ?? "",
      description: description[language] ?? "",
    })),
  }));
}

const item = (code: string, text: string) => ({ code, examples: null, explanation: null, text });

const BRAZIL = { country: "BR", language: "pt", subject: "Língua Portuguesa" } as const;

/** Word for word: Brazil's BNCC and the Common Core State Standards. */
export const WRITING_CONTEXTS = {
  anyText: {
    ...BRAZIL,
    grade: "3ª série do Ensino Médio",
    item: item(
      "EM13LP15",
      "Planejar, produzir, revisar, editar, reescrever e avaliar textos escritos e multissemióticos, considerando sua adequação às condições de produção do texto, no que diz respeito ao lugar social a ser assumido e à imagem que se pretende passar a respeito de si mesmo, ao leitor pretendido, ao veículo e mídia em que o texto ou produção cultural vai circular, ao contexto imediato e sócio-histórico mais geral, ao gênero textual em questão e suas regularidades, à variedade linguística apropriada a esse contexto e ao uso do conhecimento dos aspectos notacionais (ortografia padrão, pontuação adequada, mecanismos de concordância nominal e verbal, regência verbal etc.), sempre que o contexto o exigir.",
    ),
    readFor: toReadFor({ age: 15, language: "pt" }),
    shelf: [],
    stage: null,
    under: ["Todos os Campos de atuação social"],
  },
  claims: {
    country: "US",
    grade: "Grade 6",
    item: item("W.6.1.a", "Introduce claim(s) and organize the reasons and evidence clearly."),
    language: "en",
    readFor: toReadFor({ age: 11, language: "en" }),
    shelf: [],
    stage: "youngTeens",
    subject: "English language arts",
    under: [
      "Write arguments to support claims with clear reasons and relevant evidence.",
      "Text Types and Purposes",
    ],
  },
  opinion: {
    ...BRAZIL,
    grade: "3º ano",
    item: item(
      "EF35LP15",
      "Opinar e defender ponto de vista sobre tema polêmico relacionado a situações vivenciadas na escola e/ou na comunidade, utilizando registro formal e estrutura adequada à argumentação, considerando a situação comunicativa e o tema/assunto do texto.",
    ),
    readFor: toReadFor({ age: 8, language: "pt" }),
    shelf: [],
    stage: "children",
    under: ["Produção de textos (escrita compartilhada e autônoma)"],
  },
  poem: {
    ...BRAZIL,
    grade: "6º ano",
    item: item(
      "EF67LP31",
      "Criar poemas compostos por versos livres e de forma fixa (como quadras e sonetos), utilizando recursos visuais, semânticos e sonoros, tais como cadências, ritmos e rimas, e poemas visuais e vídeo-poemas, explorando as relações entre imagem e texto verbal, a distribuição da mancha gráfica (poema visual) e outros recursos visuais e sonoros.",
    ),
    readFor: toReadFor({ age: 11, language: "pt" }),
    shelf: [],
    stage: "youngTeens",
    under: ["Produção de textos"],
  },
  story: {
    ...BRAZIL,
    grade: "6º ano",
    item: item(
      "EF67LP30",
      "Criar narrativas ficcionais, tais como contos populares, contos de suspense, mistério, terror, humor, narrativas de enigma, crônicas, histórias em quadrinhos, dentre outros, que utilizem cenários e personagens realistas ou de fantasia, observando os elementos da estrutura narrativa próprios ao gênero pretendido, tais como enredo, personagens, tempo, espaço e narrador, utilizando tempos verbais adequados à narração de fatos passados, empregando conhecimentos sobre diferentes modos de se iniciar uma história e de inserir os discursos direto e indireto.",
    ),
    readFor: toReadFor({ age: 11, language: "pt" }),
    shelf: [],
    stage: "youngTeens",
    under: ["Produção de textos"],
  },
} as const satisfies Record<
  string,
  WritingTaskContext & { language: string; stage: "children" | "youngTeens" | null }
>;
