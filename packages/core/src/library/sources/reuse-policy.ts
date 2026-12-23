import { BRAZILIAN_EXAM_BOARDS, mentionsName } from "@zoonk/utils/exam-boards";
import { type ReusePolicy } from "./source-contract";

type KnownPublisher = { domains: readonly string[]; names: readonly string[]; policy: ReusePolicy };

const INEP_POLICY: ReusePolicy = {
  basis:
    "INEP allows reproduction with the source cited, and exams are official acts that Brazil's copyright law (Law 9,610/98, article 8) doesn't protect. Third-party texts and images inside questions keep their rights, so quote them briefly with credit.",
  honorTakedowns: false,
  pastQuestions: "allowedWithCitation",
  termsUrl: null,
};

const BRAZILIAN_BOARD_POLICY: ReusePolicy = {
  basis:
    "Brazil's Supreme Court held that reproducing exam questions with the source cited doesn't infringe copyright. Some boards have asked sites to remove questions, so takedown requests are honored.",
  honorTakedowns: true,
  pastQuestions: "allowedWithCitation",
  termsUrl: null,
};

const COLLEGE_BOARD_POLICY: ReusePolicy = {
  basis:
    "College Board's terms forbid reusing its questions and using them with generative AI, so practice uses original questions in the same style.",
  honorTakedowns: true,
  pastQuestions: "notAllowed",
  termsUrl: "https://www.collegeboard.org/site-terms",
};

const KNOWN_PUBLISHERS: readonly KnownPublisher[] = [
  { domains: ["inep.gov.br", "enem.inep.gov.br"], names: ["inep", "enem"], policy: INEP_POLICY },
  {
    domains: BRAZILIAN_EXAM_BOARDS.flatMap((board) => board.domains),
    names: BRAZILIAN_EXAM_BOARDS.flatMap((board) => board.names),
    policy: BRAZILIAN_BOARD_POLICY,
  },
  {
    domains: ["collegeboard.org", "sat.collegeboard.org", "apstudents.collegeboard.org"],
    names: ["college board", "collegeboard"],
    policy: COLLEGE_BOARD_POLICY,
  },
];

/**
 * Publishers of textbooks and teaching material, and paid or shared-by-users platforms. What they
 * sell is theirs, so nothing we write starts from it: not shown, not reworded, not read.
 */
const REFUSED_PUBLISHERS: readonly { domains: readonly string[]; names: readonly string[] }[] = [
  { domains: ["ftd.com.br", "ftdeducacao.com.br"], names: ["ftd educação", "editora ftd"] },
  { domains: ["moderna.com.br"], names: ["editora moderna"] },
  { domains: ["santillana.com", "santillana.com.br"], names: ["santillana"] },
  { domains: ["smeducacao.com.br", "grupo-sm.com"], names: ["sm educação", "edições sm"] },
  {
    domains: ["somoseducacao.com.br", "atica.com.br", "scipione.com.br", "editorasaraiva.com.br"],
    names: ["somos educação", "editora ática", "editora scipione", "editora saraiva"],
  },
  { domains: ["editoradobrasil.com.br"], names: ["editora do brasil"] },
  { domains: ["geekie.com.br"], names: ["geekie"] },
  { domains: ["arvore.com.br"], names: ["árvore educação"] },
  { domains: ["pearson.com", "savvas.com"], names: ["pearson education", "savvas"] },
  { domains: ["mheducation.com", "mcgrawhill.com"], names: ["mcgraw hill", "mcgraw-hill"] },
  { domains: ["hmhco.com"], names: ["houghton mifflin harcourt"] },
  { domains: ["cengage.com"], names: ["cengage"] },
  { domains: ["scholastic.com"], names: ["scholastic"] },
  { domains: ["twinkl.com", "twinkl.com.br", "twinkl.co.uk"], names: ["twinkl"] },
  { domains: ["teacherspayteachers.com"], names: ["teachers pay teachers"] },
  { domains: ["education.com", "ixl.com"], names: ["ixl learning"] },
  { domains: ["brainly.com", "brainly.com.br"], names: ["brainly"] },
  { domains: ["scribd.com", "passeidireto.com", "studocu.com", "coursehero.com"], names: [] },
];

function getHostname(url: string | null | undefined): string | null {
  if (!url || !URL.canParse(url)) {
    return null;
  }

  return new URL(url).hostname.replace(/^www\./u, "");
}

function matchesDomain({ domains, hostname }: { domains: readonly string[]; hostname: string }) {
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function findKnownPublisher({
  publisher,
  url,
}: {
  publisher?: string | null;
  url?: string | null;
}): KnownPublisher | undefined {
  const hostname = getHostname(url);

  return KNOWN_PUBLISHERS.find(
    (known) =>
      (hostname !== null && matchesDomain({ domains: known.domains, hostname })) ||
      known.names.some((name) => mentionsName({ name, text: publisher ?? "" })),
  );
}

export function isRefusedPublisher({
  publisher,
  url,
}: {
  publisher?: string | null;
  url?: string | null;
}): boolean {
  const hostname = getHostname(url);

  return REFUSED_PUBLISHERS.some(
    ({ domains, names }) =>
      (hostname !== null && matchesDomain({ domains, hostname })) ||
      names.some((name) => mentionsName({ name, text: publisher ?? "" })),
  );
}

/** Only `allowedWithCitation` permits quoting; null means the publisher's terms still need checking. */
export function getKnownReusePolicy(input: {
  publisher?: string | null;
  url?: string | null;
}): ReusePolicy | null {
  return findKnownPublisher(input)?.policy ?? null;
}
