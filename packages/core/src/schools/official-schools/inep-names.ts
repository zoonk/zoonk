import { removeAccents } from "@zoonk/utils/string";
import { quietName } from "./quiet-name";
import { type Shortened, spellOut } from "./spell-out";

/** Initials that say what kind of school it is. */
const KINDS =
  "CAIC CEEBJA CEEI CEEJA CEF CEI CEIC CEIM CEJA CEM CEMEI CETI CEU CIEP CMEB CMEF CMEI EBM ECIT EE EEB EEEF EEEFM EEEM EEEP EEF EEFM EEFTI EEI EEIEF EEIF EEM EEMTI EIEF EM EMEB EMEF EMEI EMEIEF EMEIF EMTI EPG NEI NEIC NEIM PEM UE UEB UEF UMEI";

/** Spaced out as the census writes them too: "E M E F". Longest first, so none takes the start of another. */
const KIND = KINDS.split(" ")
  .toSorted((a, b) => b.length - a.length)
  .map((kind) => kind.replaceAll(/(?<=\w)(?=\w)/gu, " ?"))
  .join("|");

const TITLE =
  "BARAO|BRIGADEIRO|CAP|CAPITAO|CEL|COMENDADOR|CONDE|CONEGO|CORONEL|DEP|DEPUTADO|DES|DESEMBARGADOR|DIACONO|DOM|DONA|DOUTORA?|DRA?|EMBAIXADOR|ENGENHEIRO|FREI|GAL|GENERAL|GOV|GOVERNADOR|IRMAO?|JORNALISTA|MAL|MADRE|MAESTRO|MAJOR|MARECHAL|MINISTRO|MONS|MONSENHOR|PADRE|PAPA|PASTOR|PE|PREF|PREFEITO|PRES|PRESIDENTE|PRINC|PRINCESA|PROFESSORA?|PROF|PROFA|PROF[ªº]|SARGENTO|SEN|SENADOR|TENENTE|VER|VEREADORA?|VISCONDE";

/** "E M", "C E C" and "C E CM" after a school's name in Paraná. */
const PARANA_KINDS = new Map([
  ["C", "COLEGIO"],
  ["C E", "COLEGIO ESTADUAL"],
  ["E", "ESCOLA"],
  ["E E", "ESCOLA ESTADUAL"],
  ["E M", "ESCOLA MUNICIPAL"],
  ["E R", "ESCOLA RURAL"],
  ["E R M", "ESCOLA RURAL MUNICIPAL"],
]);

/** The stages it teaches close a name in Paraná, often stuck to the word before: "C E PROFAEF M". */
const PARANA_STAGES =
  / ?(?:E ?I )?(?:E ?F|E ?M(?= PROFIS))(?: ?(?:M|N|P|PRO|PROFIS))*(?: MOD(?: ED?)? ESP)?$/u;

const PARANA_END = new RegExp(
  `^(?<who>.+?) (?<kind>C E|E E|E R M|E M|E R|C|E)(?<field> C| DO C)?(?<military> C ?M)?(?: E)?(?: (?<title>${TITLE}|D[AEO]?))?$`,
  "u",
);

const LONG_KIND =
  "CENTRO (?:MUN(?:ICIPAL)? )?(?:DE EDUCACAO INFANTIL|EDUCACIONAL)|COLEGIO|CRECHE|EDUCANDARIO|INSTITUTO";

const KIND_LAST = new RegExp(
  `^(?<who>.+?) (?<kind>${KIND}|${LONG_KIND})(?: (?<title>${TITLE}))?$`,
  "u",
);

const TITLE_LAST = new RegExp(`^(?<who>.+ .+) (?<title>${TITLE})$`, "u");

const KIND_FIRST = new RegExp(
  `^(?<kind>(?:CEL JTO A EE|${KIND}|ESC(?:OLA)?(?: (?:MUL|MUN|EST|MUNICIPAL|ESTADUAL|PART))?|COL(?:EGIO)?(?: ESTADUAL)?|CRECHE(?: MUNICIPAL)?|ETEC)(?: (?:DIRET|INDIR))?) (?<who>.+)$`,
  "u",
);

const SAYS_ITS_KIND =
  /\b(?:ASSOC\w*|CASA|CDP|CENTRO|COL|COLEGIO|COTIL|COTUCA|CRECHE|ESC|ESCOLA|ETEC|FATEC|FUNDACAO|INSTITUTO|NUCLEO|PENITENCIARIA|UNIDADE)\b/u;

function turnParana(name: string): string | null {
  const stages = PARANA_STAGES.exec(name);
  const parts = stages && PARANA_END.exec(name.slice(0, stages.index))?.groups;

  if (!parts) {
    return null;
  }

  return [
    PARANA_KINDS.get(parts.kind ?? ""),
    parts.field && "DO CAMPO",
    parts.military && "CÍVICO-MILITAR",
    parts.title === "D" ? "DOM" : parts.title,
    parts.who,
  ]
    .filter(Boolean)
    .join(" ");
}

/** A place can come before the person: "JARDIM CLARO - ANA SOUZA". */
function sayTitleFirst({ title, who }: { title: string | undefined; who: string }): string {
  return title ? who.replace(/(?<=^|^.* - )(?!.* - )/u, `${title} `) : who;
}

/** What a name says of its school's kind and its person's title, wherever it says them. */
function readFiled(name: string) {
  const first = KIND_FIRST.exec(name)?.groups;
  const last = first ? undefined : KIND_LAST.exec(name)?.groups;
  const named = first ?? last;
  const who = named?.who ?? name;
  const titled = TITLE_LAST.exec(who)?.groups;

  return {
    kind: named?.kind?.replaceAll(/(?<=^|\s)(?:\w )+\w$/gu, (spaced) => spaced.replaceAll(" ", "")),
    title: last?.title ?? titled?.title,
    who: titled?.who ?? who,
  };
}

/** The census of some states files a school by its person: "ANA SOUZA PROFA EMEF" is EMEF Profa Ana Souza. */
function turnAround({ isState, name, state }: { isState: boolean; name: string; state: string }) {
  const parana = state === "PR" ? turnParana(name) : null;

  if (parana) {
    return parana;
  }

  const { kind, title, who } = readFiled(name.replace(/ EFM$/u, ""));
  // São Paulo's own schools are filed with no kind at all.
  const isUnnamed = isState && state === "SP" && !kind && !SAYS_ITS_KIND.test(name);

  return [isUnnamed ? "EE" : kind, sayTitleFirst({ title, who })].filter(Boolean).join(" ");
}

const SHORTENED: Shortened = [
  // A city's own code, and the company behind a school.
  [/^\d{4,}[\s-]+/gu, ""],
  [/[\s-]*\b(?:LTDA|EIRELI)\b\.?(?:[\s-]*\b(?:ME|EPP)\b)?/gu, ""],
  [/[\s-]+(?:ME|EPP)$/gu, ""],
  [/(?<=^CEI) (?:IN)?DIRET?\b/gu, ""],
  [/^CEL JTO A\b/gu, "Centro de Línguas junto à"],
  [/^ESC PART (?=CENTRO|COLEGIO|ESCOLA|INSTITUTO|JARDIM ESCOLA)/gu, ""],
  [/^EDI\b/gu, "Espaço de Desenvolvimento Infantil"],
  [/^CR P CONV\b/gu, "Creche Conveniada"],
  [/^CR\b/gu, "Creche"],
  [/^GR\b/gu, "Grupo"],
  [/\bED BAS\b/gu, "Educação Básica"],
  [/\bED (?=INF|ESP)/gu, "Educação "],
  [/\bEDUC\b/gu, "Educação"],
  [/\bPRE[\s-]+ESC(?:OLA)?\b/gu, "Pré-Escola"],
  [/\b(?:NSR?A|N(?:OSSA)? (?:SRA?|SENHORA)|N ?S(?= D[AEO]S? | APARECIDA))\b/gu, "Nossa Senhora"],
  [/\bD (?=BOSCO|JOAO|PEDRO)/gu, "Dom "],
  [
    /\bS (?=ANTONIO|BENEDITO|FRANCISCO|JOAO|JOAQUIM|JORGE|JOSE|LUIZ|MIGUEL|PAULO|PEDRO|SEBASTIAO|VICENTE)/gu,
    "São ",
  ],
  [/(?<=\S )PE (?!DE\b)/gu, "Padre "],
  [/\bPROF[ªA](?=\s|$)/gu, "Professora"],
  [/\bPROFº?(?=\s|$)/gu, "Professor"],
  [/\bMª(?=\s|$)/gu, "Maria"],
  [/\bDR[ªA](?=\s|$)/gu, "Doutora"],
  [/\bDRº?(?=\s|$)/gu, "Doutor"],
];

const WORDS = new Map(
  Object.entries({
    AP: "Aparecida",
    ATEND: "Atendimento",
    BAS: "Básica",
    CAP: "Capitão",
    CEL: "Coronel",
    COL: "Colégio",
    CONV: "Conveniada",
    DEP: "Deputado",
    DES: "Desembargador",
    DESENV: "Desenvolvimento",
    ENS: "Ensino",
    ESC: "Escola",
    EST: "Estadual",
    FAZ: "Fazenda",
    FUN: "Fundamental",
    FUND: "Fundamental",
    GAL: "General",
    GOV: "Governador",
    IND: "Indígena",
    INF: "Infantil",
    INFAN: "Infantil",
    INST: "Instituto",
    JD: "Jardim",
    MAL: "Marechal",
    MED: "Médio",
    MONS: "Monsenhor",
    MUL: "Municipal",
    MUN: "Municipal",
    ORIENT: "Orientação",
    PART: "Particular",
    POV: "Povoado",
    PREF: "Prefeito",
    PRES: "Presidente",
    PRINC: "Princesa",
    PROFIS: "Profissional",
    SEN: "Senador",
    SRA: "Senhora",
    STA: "Santa",
    STO: "Santo",
    TEC: "Técnico",
    UNID: "Unidade",
    VER: "Vereador",
  }),
);

/** The census writes no accents. These are the words its names use most, and the ones an ending below would get wrong. */
const ACCENTED =
  "Abraço Acadêmica Acadêmico Agrícola Água Águia Álvares Álvaro Alcântara Amanhã América Américo André Angélica Ângela Ângelo Araújo Árvore Atlântico Básica Básico Belém Berçário Betânia Bilíngue Câmara Canaã Cândida Cândido Cássia Ceará Ceilândia César Cícero Cívico Cláudia Cláudio Comunitária Concórdia Cônego Córrego Criança Crianças Cristã Débora Dinâmica Dinâmico Érico Espaço Espírito Evangélica Evangélico Fábio Fátima Fé Félix Flávia Flávio Glória Goiânia Gonçalo Gonçalves Graças Guimarães Harmonia História Igarapé Indígena Inês Íris Irmã Jeová Jerônimo José Josué Júnior Lápis Lourenço Luís Magalhães Mágica Mágico Mãe Mães Mamãe Manhã Márcia Márcio Mauá Médici Memória Mendonça Mônica Município Música Nazaré Noé Noêmia Núcleo Olímpia Olímpio Padaria Paraíba Paraíso Pacífico Paraná Pássaro Pássaros Penitenciária Período Perpétuo Piauí Política Politécnica Português Princípio Príncipe Pública Público Quitéria Raízes Régia Régis República Românica Sá Sabiá Saúde Século Serviço Sinfonia Sítio Tânia Técnica Técnico Teresópolis Três Tomé Valéria Verônica Vitória Viúva Zé".split(
    " ",
  );

/** How its commonest endings are accented. "MARIA", "ALEGRIA" and "CIDADANIA" have none. */
const ENDINGS: readonly (readonly [RegExp, string])[] = [
  [/(?<=\w)CAO$/u, "ÇÃO"],
  [/(?<=\w)(?<!BR)ANCA$/u, "ANÇA"],
  [/(?<=\w)COES$/u, "ÇÕES"],
  [/(?<=\w)AO$/u, "ÃO"],
  [/(?<=\w{3})OES$/u, "ÕES"],
  [/A(?=(?:NCI[AO]S?|NDIA|NIO)$)/u, "Â"],
  [/A(?=(?:[CDRS]IO|LI[AO]|VI[AO])$)/u, "Á"],
  [/E(?=NC?I[AO]S?$)/u, "Ê"],
  [/E(?=(?:LI[AO]|(?:TR|RC|RG|[BCDGRS])IO)$)/u, "É"],
  [/I(?=(?:[CDGLNV]I[AO]|LVI[AO]|NDI[AO]|[PRS]IO)$)/u, "Í"],
  [/O(?=NC?I[AO]$)/u, "Ô"],
  [/O(?=(?:[CDPRSV]IO|GIC[AO]S?)$)/u, "Ó"],
  [/U(?=(?:[CL]I[AO]|RCIO)$)/u, "Ú"],
];

for (const word of ACCENTED) {
  WORDS.set(removeAccents(word).toUpperCase(), word);
}

function sayWord(word: string): string {
  const known = WORDS.get(word.replace(/\.$/u, ""));

  return (
    known?.toUpperCase() ??
    ENDINGS.reduce((said, [ending, accented]) => said.replace(ending, accented), word)
  );
}

/** "EM" is a municipal school's initials, or only a word: "Escola em Tempo Integral". */
const JUST_IN = /(?<=[\p{Ll}\d]) EM (?=Ação|Cristo|Deus|Educação|Ensino|Período|Regime|Tempo)/gu;

/** A Brazilian school as its people say it, from what the census files it under. */
export function sayInepName(school: { isState: boolean; name: string; state: string }): string {
  const said = spellOut(turnAround(school), SHORTENED)
    .split(" ")
    .map((word) => sayWord(word))
    .join(" ");

  return quietName(said).replaceAll(JUST_IN, " em ");
}
