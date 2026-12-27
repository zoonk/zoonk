import { type EarlyWriting, type WritingStage } from "../writing-stages-schema";

const READ_ON = "2026-12-27";

/** What Ferreiro and Teberosky's four levels look like, which is the same in each language they were studied in. */
const LEVELS: Omit<WritingStage, "sample">[] = [
  {
    about: {
      de: "Malt eigene Zeichen und Buchstaben und weiß schon, dass Schreiben kein Zeichnen ist.",
      en: "Makes marks and letters of their own, and knows that writing isn’t drawing.",
      es: "Hace marcas y letras a su manera, y ya sabe que escribir no es dibujar.",
      fr: "Trace des signes et des lettres à sa façon, et sait déjà qu’écrire n’est pas dessiner.",
      it: "Fa segni e lettere a modo suo, e sa già che scrivere non è disegnare.",
      ja: "自分なりのしるしや文字を書き、書くことと絵をかくことの違いがわかっています。",
      ko: "자기만의 표시와 글자를 쓰고, 쓰기와 그리기가 다르다는 것을 알아요.",
      pl: "Stawia własne znaki i litery i wie już, że pisanie to nie rysowanie.",
      pt: "Faz marcas e letras do seu jeito e já sabe que escrever não é desenhar.",
      tr: "Kendince işaretler ve harfler yapıyor, yazmanın resim yapmak olmadığını biliyor.",
    },
    key: "pre-syllabic",
    name: { en: "Pre-syllabic", es: "Presilábico", it: "Presillabica", pt: "Pré-silábica" },
  },
  {
    about: {
      de: "Schreibt für jeden Teil eines Wortes einen Buchstaben.",
      en: "Writes one letter for each part of a word.",
      es: "Escribe una letra por cada parte de la palabra.",
      fr: "Écrit une lettre pour chaque partie du mot.",
      it: "Scrive una lettera per ogni parte della parola.",
      ja: "ことばの区切りごとに、文字をひとつずつ書いています。",
      ko: "낱말의 한 부분마다 글자를 하나씩 써요.",
      pl: "Pisze jedną literę na każdą część wyrazu.",
      pt: "Escreve uma letra para cada parte da palavra.",
      tr: "Kelimenin her parçası için bir harf yazıyor.",
    },
    key: "syllabic",
    name: { en: "Syllabic", es: "Silábico", it: "Sillabica", pt: "Silábica" },
  },
  {
    about: {
      de: "Schreibt immer mehr Laute eines Wortes, und einige fehlen noch.",
      en: "Writes more and more of a word’s sounds, with some still to come.",
      es: "Escribe cada vez más sonidos de la palabra, y todavía faltan algunos.",
      fr: "Écrit de plus en plus de sons du mot, et il en manque encore quelques-uns.",
      it: "Scrive sempre più suoni della parola, e qualcuno manca ancora.",
      ja: "ことばの音をだんだん多く書けるようになり、まだ抜ける音もあります。",
      ko: "낱말의 소리를 점점 더 많이 쓰고, 아직 빠지는 소리도 있어요.",
      pl: "Zapisuje coraz więcej głosek w wyrazie, a niektórych jeszcze brakuje.",
      pt: "Escreve cada vez mais sons da palavra, e alguns ainda faltam.",
      tr: "Kelimedeki sesleri giderek daha çok yazıyor, bazıları henüz eksik.",
    },
    key: "syllabic-alphabetic",
    name: {
      en: "Syllabic-alphabetic",
      es: "Silábico-alfabético",
      it: "Sillabico-alfabetica",
      pt: "Silábico-alfabética",
    },
  },
  {
    about: {
      de: "Schreibt alle Laute eines Wortes. Die Rechtschreibung kommt mit der Zeit.",
      en: "Writes every sound in a word. Spelling comes with time.",
      es: "Escribe todos los sonidos de la palabra. La ortografía viene con el tiempo.",
      fr: "Écrit tous les sons du mot. L’orthographe vient avec le temps.",
      it: "Scrive tutti i suoni della parola. L’ortografia arriva con il tempo.",
      ja: "ことばの音をすべて書けます。正しい表記は少しずつ身につきます。",
      ko: "낱말의 소리를 모두 써요. 맞춤법은 차차 익혀요.",
      pl: "Zapisuje wszystkie głoski w wyrazie. Ortografia przyjdzie z czasem.",
      pt: "Escreve todos os sons da palavra. A ortografia vem com o tempo.",
      tr: "Kelimedeki bütün sesleri yazıyor. Yazım kuralları zamanla gelir.",
    },
    key: "alphabetic",
    name: { en: "Alphabetic", es: "Alfabético", it: "Alfabetica", pt: "Alfabética" },
  },
];

function withSamples(samples: readonly string[]): WritingStage[] {
  return LEVELS.map((level, index) => ({ ...level, sample: samples[index] ?? null }));
}

/** The stages American teachers use, with what each does to one word on its author's own chart. */
const ENGLISH_STAGES: WritingStage[] = [
  {
    about: {
      de: "Schreibt Zeichen und Buchstaben, die noch nicht für Laute stehen.",
      en: "Writes marks and letters that don’t stand for sounds yet.",
      es: "Escribe marcas y letras que todavía no representan sonidos.",
      fr: "Écrit des signes et des lettres qui ne représentent pas encore des sons.",
      it: "Scrive segni e lettere che non rappresentano ancora dei suoni.",
      ja: "しるしや文字を書いていて、まだ音とは結びついていません。",
      ko: "표시와 글자를 쓰고, 아직 소리와는 이어지지 않아요.",
      pl: "Pisze znaki i litery, które jeszcze nie oznaczają głosek.",
      pt: "Escreve marcas e letras que ainda não representam sons.",
      tr: "Henüz seslerin karşılığı olmayan işaretler ve harfler yazıyor.",
    },
    key: "precommunicative",
    name: { en: "Precommunicative" },
    // The chart says only "random letters", so this is the zigzag Ferreiro saw before any letter.
    sample: "/\\/\\/\\",
  },
  {
    about: {
      de: "Schreibt für einige Laute eines Wortes einen Buchstaben.",
      en: "Writes a letter for some of the sounds in a word.",
      es: "Escribe una letra para algunos de los sonidos de la palabra.",
      fr: "Écrit une lettre pour certains sons du mot.",
      it: "Scrive una lettera per alcuni suoni della parola.",
      ja: "ことばの音のいくつかを文字で書いています。",
      ko: "낱말의 소리 가운데 몇 개를 글자로 써요.",
      pl: "Pisze litery dla niektórych głosek w wyrazie.",
      pt: "Escreve uma letra para alguns dos sons da palavra.",
      tr: "Kelimedeki bazı sesler için harf yazıyor.",
    },
    key: "semiphonetic",
    name: { en: "Semiphonetic" },
    sample: "mtr",
  },
  {
    about: {
      de: "Schreibt jeden Laut, der im Wort zu hören ist.",
      en: "Writes every sound they hear in a word.",
      es: "Escribe cada sonido que oye en la palabra.",
      fr: "Écrit chaque son qui s’entend dans le mot.",
      it: "Scrive ogni suono che sente nella parola.",
      ja: "ことばの中で聞こえた音をすべて書いています。",
      ko: "낱말에서 들리는 소리를 모두 써요.",
      pl: "Zapisuje każdą głoskę, którą słyszy w wyrazie.",
      pt: "Escreve cada som que ouve na palavra.",
      tr: "Kelimede duyduğu her sesi yazıyor.",
    },
    key: "phonetic",
    name: { en: "Phonetic" },
    sample: "mostr",
  },
  {
    about: {
      de: "Denkt beim Schreiben auch daran, wie ein Wort aussieht.",
      en: "Thinks about how a word looks too, not only how it sounds.",
      es: "Piensa también en cómo se ve la palabra, no solo en cómo suena.",
      fr: "Pense aussi à l’allure du mot, pas seulement à ses sons.",
      it: "Pensa anche a come si presenta la parola, non solo a come suona.",
      ja: "音だけでなく、ことばの見た目も考えて書いています。",
      ko: "소리뿐 아니라 낱말의 생김새도 생각하며 써요.",
      pl: "Myśli też o tym, jak wyraz wygląda, a nie tylko jak brzmi.",
      pt: "Pensa também em como a palavra é, não só em como ela soa.",
      tr: "Kelimenin yalnızca sesini değil, görünüşünü de düşünüyor.",
    },
    key: "transitional",
    name: { en: "Transitional" },
    sample: "monstur",
  },
  {
    about: {
      de: "Schreibt die meisten Alltagswörter richtig.",
      en: "Spells most everyday words right.",
      es: "Escribe bien la mayoría de las palabras de todos los días.",
      fr: "Écrit correctement la plupart des mots courants.",
      it: "Scrive bene la maggior parte delle parole di tutti i giorni.",
      ja: "ふだん使うことばのほとんどを正しく書けます。",
      ko: "자주 쓰는 낱말을 대부분 바르게 써요.",
      pl: "Większość codziennych wyrazów pisze poprawnie.",
      pt: "Escreve certo a maioria das palavras do dia a dia.",
      tr: "Günlük kelimelerin çoğunu doğru yazıyor.",
    },
    key: "conventional",
    name: { en: "Conventional" },
    sample: "monster",
  },
];

/**
 * For a language nobody read a study of. A stage by syllables fits few of them, so these are only the turns
 * Ferreiro finds in all: marks, letters, then sounds.
 */
const ANY_LANGUAGE_STAGES: WritingStage[] = [
  {
    about: {
      de: "Malt eigene Zeichen und weiß schon, dass Schreiben kein Zeichnen ist.",
      en: "Makes marks of their own, and knows that writing isn’t drawing.",
      es: "Hace sus propias marcas y ya sabe que escribir no es dibujar.",
      fr: "Trace ses propres signes et sait déjà qu’écrire n’est pas dessiner.",
      it: "Fa segni tutti suoi e sa già che scrivere non è disegnare.",
      ja: "自分なりのしるしをかき、書くことと絵をかくことの違いがわかっています。",
      ko: "자기만의 표시를 하고, 쓰기와 그리기가 다르다는 것을 알아요.",
      pl: "Stawia własne znaki i wie już, że pisanie to nie rysowanie.",
      pt: "Faz suas próprias marcas e já sabe que escrever não é desenhar.",
      tr: "Kendi işaretlerini yapıyor, yazmanın resim yapmak olmadığını biliyor.",
    },
    key: "marks",
    name: {
      de: "Zeichen",
      en: "Marks",
      es: "Marcas",
      fr: "Signes",
      it: "Segni",
      ja: "しるし",
      ko: "표시",
      pl: "Znaki",
      pt: "Marcas",
      tr: "İşaretler",
    },
    sample: null,
  },
  {
    about: {
      de: "Schreibt echte Buchstaben, die noch nicht zu den Lauten passen.",
      en: "Writes real letters, not yet for the sounds they stand for.",
      es: "Escribe letras de verdad, todavía no por su sonido.",
      fr: "Écrit de vraies lettres, pas encore pour leurs sons.",
      it: "Scrive lettere vere, non ancora per il loro suono.",
      ja: "本物の文字を書いていて、音との対応はこれからです。",
      ko: "진짜 글자를 쓰고, 소리에 맞추는 것은 이제부터예요.",
      pl: "Pisze prawdziwe litery, jeszcze bez związku z głoskami.",
      pt: "Escreve letras de verdade, ainda não pelo som delas.",
      tr: "Gerçek harfler yazıyor, seslerle eşleşmesi henüz başlamadı.",
    },
    key: "letters",
    name: {
      de: "Buchstaben",
      en: "Letters",
      es: "Letras",
      fr: "Lettres",
      it: "Lettere",
      ja: "文字",
      ko: "글자",
      pl: "Litery",
      pt: "Letras",
      tr: "Harfler",
    },
    sample: null,
  },
  {
    about: {
      de: "Schreibt einige Laute eines Wortes, und andere fehlen noch.",
      en: "Writes some of a word’s sounds, with others still to come.",
      es: "Escribe algunos sonidos de la palabra, y todavía faltan otros.",
      fr: "Écrit certains sons du mot, et il en manque encore d’autres.",
      it: "Scrive alcuni suoni della parola, e altri mancano ancora.",
      ja: "ことばの音のいくつかを書けて、まだ抜ける音もあります。",
      ko: "낱말의 소리 가운데 몇 개를 쓰고, 아직 빠지는 소리도 있어요.",
      pl: "Zapisuje niektóre głoski w wyrazie, a innych jeszcze brakuje.",
      pt: "Escreve alguns sons da palavra, e outros ainda faltam.",
      tr: "Kelimedeki bazı sesleri yazıyor, bazıları henüz eksik.",
    },
    key: "some-sounds",
    name: {
      de: "Einige Laute",
      en: "Some sounds",
      es: "Algunos sonidos",
      fr: "Certains sons",
      it: "Alcuni suoni",
      ja: "一部の音",
      ko: "몇몇 소리",
      pl: "Niektóre głoski",
      pt: "Alguns sons",
      tr: "Bazı sesler",
    },
    sample: null,
  },
  {
    about: LEVELS.at(-1)?.about ?? {},
    key: "every-sound",
    name: {
      de: "Alle Laute",
      en: "Every sound",
      es: "Todos los sonidos",
      fr: "Tous les sons",
      it: "Tutti i suoni",
      ja: "すべての音",
      ko: "모든 소리",
      pl: "Wszystkie głoski",
      pt: "Todos os sons",
      tr: "Bütün sesler",
    },
    sample: null,
  },
];

const FERREIRO = {
  readOn: READ_ON,
  url: "https://www.uv.mx/cpue/num3/inves/completos/ferreiro_escritura_antes_letra.html",
};

/** Each sample is what children in its source wrote for one word, and only the last is the word itself. */
export const EARLY_WRITING: EarlyWriting = {
  lists: [
    {
      language: "en",
      source: {
        at: "Gentry's developmental stages, scoring chart (p. 5), “monster”",
        readOn: READ_ON,
        url: "https://hawksites.newpaltz.edu/literacy/files/2018/10/MONSTER-TEST-2ns0tmb.pdf",
      },
      stages: ENGLISH_STAGES,
    },
    {
      language: "es",
      source: {
        ...FERREIRO,
        at: "Ferreiro, “La escritura antes de la letra”: Silvia's circles, then “mariposa” by Francisco and by Victoria",
      },
      stages: withSamples(["ooooo", "aioa", "maiosa", "mariposa"]),
    },
    {
      language: "it",
      source: {
        at: "Padula, “L'alba della scrittura nella scuola primaria”, pp. 99-100: scribbles, then “camino”",
        readOn: READ_ON,
        url: "https://journals.francoangeli.it/index.php/qds/article/download/22852/4291/111709",
      },
      stages: withSamples(["/\\/\\/\\", "CMN", "CMINO", "CAMINO"]),
    },
    {
      language: "pt",
      source: {
        at: "Cavalcanti, Oliveira e Morais, “Implicações da metodologia da psicogênese da escrita”, “jacaré”: children 001 (p. 16) and 203, before and after reading it (p. 30)",
        readOn: READ_ON,
        url: "https://ead.ufpe.br/documents/39399/2407231/CAVALCANTI%3B+OLIVEIRA%3B+MORAIS+-+2014.2.pdf/759cc29a-5e14-400f-bdf9-ece7918ec604",
      },
      stages: withSamples(["APLSSUN", "JAE", "JACAE", "JACARÉ"]),
    },
    {
      language: null,
      source: { ...FERREIRO, at: "Ferreiro, “La escritura antes de la letra”: the three periods" },
      stages: ANY_LANGUAGE_STAGES,
    },
  ],
  subjects: ["language"],
};
