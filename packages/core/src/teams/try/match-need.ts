import { type SupportedLocale } from "@zoonk/utils/locale";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { listNearSubjects } from "../../requirements/laws-here";
import { type LawCard, type RequirementPlace } from "../../requirements/requirement-contract";
import { hasLessons, lawCards } from "../../requirements/requirements";
import { holdsIn } from "../../requirements/where";
import { isTheirOwn, listLawSubjects, toPlainWords } from "../library/law-words";

export type VisitorPlace = Pick<RequirementPlace, "city" | "country" | "region">;

type Matched = { cardId: string; kind: "law" } | { kind: "practice"; readyId: string };

const TALKS: readonly (readonly [readyId: string, said: RegExp])[] = [
  [
    "told-about-harassment",
    /\b(?:reports?|tells?|told|complains?|conta|relata|denuncia)\b.*\b(?:harass\w*|assedio|acoso)|\b(?:ouvir|acolher|atender|receber)\b.*\b(?:denuncia|assedio)/u,
  ],
  [
    "no-to-a-raise",
    /\b(?:(?:for|to|refus\w+) (?:a |an? pay )?raises?|pay raises?|aumento de salario|pedidos? de aumento|aumento de sueldo)\b/u,
  ],
  [
    "hard-feedback",
    /\b(?:(?:giv\w+|hard|difficult|negative|honest|tough) (?:\w+ )?feedback|dar (?:um )?feedback|feedback (?:dificil|negativo)|(?:difficult|hard) (?:conversations?|talks?)|conversas? dificei?s|conversacion(?:es)? dificil(?:es)?)\b/u,
  ],
  [
    "too-expensive",
    /\b(?:too expensive|(?:without|refus\w+|no to|asks? for|giving|handl\w+) (?:\w+ )?discounts?|price objections?|sales objections?|pedidos? de desconto|(?:sem|pede|pedem|dar) descontos?|muito caro|(?:es)?ta caro|fala\w* d[eo] preco|negociar preco|objec(?:ao|oes)|muy caro|piden? descuentos?)\b/u,
  ],
  [
    "first-call",
    /\b(?:cold[- ]call\w*|first sales calls?|prospecting|ligacao fria|ligar para (?:novos )?clientes|llamadas? en frio)\b/u,
  ],
  [
    "strangers-address",
    /\b(?:(?:verify|check|confirm)\w* (?:who|identity|callers?)|impersonat\w+|confirmar (?:a identidade|quem)|se passa\w* por|verificar la identidad)\b/u,
  ],
  [
    "refund-after-45-days",
    /\b(?:no to (?:a )?(?:customers?|refunds?)|refunds?|(?:handl\w+|customer|product) returns|reembolsos?|devoluc(?:ao|oes|ion|iones)|trocas e devolucoes)\b/u,
  ],
  [
    "sofa-arrived-torn",
    /\b(?:(?:angry|upset|difficult|rude|furious|unhappy|annoyed) (?:customers?|clients?|callers?|guests?|patients?|people)|(?:handl\w+|answer\w*|customer|deal\w* with) complaints?|de-?escalat\w+|(?:clientes?|pacientes?|hospedes?|gente) (?:\w+ )?(?:brav[oa]s?|irritad[oa]s?|nervos[oa]s?|dificei?s|dificil(?:es)?|chatead[oa]s?|insatisfeit[oa]s?|enojad[oa]s?|enfadad[oa]s?|molest[oa]s?)|reclamac(?:ao|oes)|reclamos?|quejas?)\b/u,
  ],
];

const RANKS = { maybe: 1, no: 2, yes: 0 } as const;

/** In a country whose states have laws of their own, a visitor whose state we don't know may be in any. */
function rankIn(place: VisitorPlace, card: LawCard): number {
  return !place.region && card.places.some(({ country }) => country === place.country)
    ? RANKS.maybe
    : RANKS[holdsIn(card.places, place)];
}

function speaks(card: LawCard, locale: SupportedLocale): boolean {
  return locale === "en" || card.languages.includes(locale);
}

type Asked = { locale: SupportedLocale; need: string; place: VisitorPlace };

function pickCard(cards: readonly LawCard[], { locale, place }: Asked): LawCard | null {
  const [card] = cards
    .filter((one) => hasLessons(one))
    .toSorted(
      (one, other) =>
        rankIn(place, one) - rankIn(place, other) ||
        Number(speaks(other, locale)) - Number(speaks(one, locale)) ||
        other.places.length - one.places.length,
    );

  return card ?? null;
}

function listNamed(need: string): LawCard[] {
  const words = toPlainWords(need);

  return lawCards.filter(({ name }) =>
    Object.values(name).some((said) => toPlainWords(said) === words),
  );
}

/** Somebody came from a law's own page, whose button sends the course's name. Wherever they are, that's the one. */
function findNamed(asked: Asked): LawCard | null {
  return pickCard(listNamed(asked.need), asked);
}

/** Somebody pressed one of our people on the site, which sends the practice's own title. */
function findNamedTalk({ locale, need }: Asked): string | null {
  const words = toPlainWords(need);

  const ready = READY_SITUATIONS.find(
    (one) => toPlainWords(getReadyPage(one, locale).page.title) === words,
  );

  return ready?.id ?? null;
}

/** Whoever pressed the course of one state said which state is theirs. One of several states says nothing yet. */
export function findPickedState(need: string): { country: string; region: string } | null {
  const [place, ...others] = listNamed(need).flatMap(({ places }) => places);

  return place?.region && others.length === 0
    ? { country: place.country, region: place.region }
    : null;
}

/**
 * Null when somebody has to read the sentence. It only answers when it's sure: a wrong course is worse than a
 * second's wait.
 */
export function matchNeed(asked: Asked): Matched | null {
  const named = findNamed(asked);

  if (named) {
    return { cardId: named.id, kind: "law" };
  }

  const talked = findNamedTalk(asked);

  if (talked) {
    return { kind: "practice", readyId: talked };
  }

  if (isTheirOwn(asked.need)) {
    return null;
  }

  const need = toPlainWords(asked.need);

  const talk = TALKS.find(([, said]) => said.test(need));

  if (talk) {
    return { kind: "practice", readyId: talk[0] };
  }

  // What stands for a subject only does where the place has no law on it, whether or not we have a course on that one.
  const [card] = listLawSubjects(asked.need, { isSure: true }).flatMap((subject) => {
    const near = listNearSubjects(subject)
      .map((one) =>
        lawCards.filter((law) => law.subject === one && rankIn(asked.place, law) < RANKS.no),
      )
      .find((some) => some.length > 0);

    return (near && pickCard(near, asked)) ?? [];
  });

  return card ? { cardId: card.id, kind: "law" } : null;
}

export function listLawsIn({ locale, place }: Omit<Asked, "need">) {
  return lawCards
    .filter((card) => hasLessons(card) && rankIn(place, card) < RANKS.no)
    .map(({ id, name }) => ({ cardId: id, title: name[locale] ?? name.en }));
}
