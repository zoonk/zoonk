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
  letter: {
    ...BRAZIL,
    grade: "4º ano",
    item: item(
      "EF04LP11",
      "Planejar e produzir, com autonomia, cartas pessoais de reclamação, dentre outros gêneros do campo da vida cotidiana, de acordo com as convenções do gênero carta e com a estrutura própria desses textos (problema, opinião, argumentos), considerando a situação comunicativa e o tema/assunto/finalidade do texto.",
    ),
    readFor: toReadFor({ age: 9, language: "pt" }),
    shelf: [],
    stage: "children",
    under: ["Produção de textos (escrita compartilhada e autônoma)"],
  },
  news: {
    ...BRAZIL,
    grade: "6º ano",
    item: item(
      "EF67LP10",
      "Produzir notícia impressa tendo em vista características do gênero – título ou manchete com verbo no tempo presente, linha fina (opcional), lide, progressão dada pela ordem decrescente de importância dos fatos, uso de 3ª pessoa, de palavras que indicam precisão –, e o estabelecimento adequado de coesão e produzir notícia para TV, rádio e internet, tendo em vista, além das características do gênero, os recursos de mídias disponíveis e o manejo de recursos de captação e edição de áudio e imagem.",
    ),
    readFor: toReadFor({ age: 11, language: "pt" }),
    shelf: [],
    stage: "youngTeens",
    under: ["Produção de textos"],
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
  play: {
    ...BRAZIL,
    grade: "7º ano",
    item: item(
      "EF69LP50",
      "Elaborar texto teatral, a partir da adaptação de romances, contos, mitos, narrativas de enigma e de aventura, novelas, biografias romanceadas, crônicas, dentre outros, indicando as rubricas para caracterização do cenário, do espaço, do tempo; explicitando a caracterização física e psicológica dos personagens e dos seus modos de ação; reconfigurando a inserção do discurso direto e dos tipos de narrador; explicitando as marcas de variação linguística (dialetos, registros e jargões) e retextualizando o tratamento da temática.",
    ),
    readFor: toReadFor({ age: 12, language: "pt" }),
    shelf: [],
    stage: "youngTeens",
    under: ["Produção de textos"],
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
