import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { decideReach } from "../../requirements/applies-to";
import { type LawCard, type RequirementPlace } from "../../requirements/requirement-contract";
import { hasLessons, lawCards } from "../../requirements/requirements";

export type VisitorPlace = Pick<RequirementPlace, "city" | "country" | "region">;

type Matched = { cardId: string; kind: "law" } | { kind: "practice"; readyId: string };
type Subject = LawCard["subject"];

/**
 * Words that name the company's own way, rule or product. Then nothing ready teaches it, and somebody has to
 * read the whole sentence.
 */
const THEIR_OWN =
  /\b(?:our|new|policy|procedure|noss[oa]s?|nov[oa]s?|politica|procedimento|nuestr[oa]s?|nuev[oa]s?)\b/u;

/** A person there who has to be answered: that's a conversation, whatever it's about. */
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

const LAWS: readonly (readonly [Subject, RegExp])[] = [
  ["harassment", /\b(?:harass\w*|assedio|acoso)\b/u],
  ["phishing", /\b(?:phish\w*|passwords?|senhas?|contrasenas?|scam emails?|golpes?)\b/u],
  [
    "healthPrivacy",
    /\b(?:hipaa|patients?.? (?:privacy|data|records?|information)|health (?:information|privacy|records?))\b/u,
  ],
  [
    "customerData",
    /\b(?:gdpr|lgpd|rgpd|ccpa|(?:personal|customers?.?|clients?.?|patients?.?) data|data (?:protection|privacy)|privacy|dados (?:pessoais|(?:d[eoa]s? )?(?:clientes?|pacientes?)|de quem e paciente)|privacidade|datos (?:personales|de (?:los )?clientes)|privacidad)\b/u,
  ],
  ["aiAtWork", /\b(?:ai (?:at work|safely|literacy|act)|ia no trabalho|ia en el trabajo)\b/u],
  ["safetyCommittee", /\bcipa\b/u],
  [
    "protectiveEquipment",
    /\b(?:ppe|protective equipment|epis?|nr-?6|equipamentos? de protecao)\b/u,
  ],
  ["machines", /\b(?:nr-?12|(?:machine|machinery) safety|seguranca (?:em|com|de|das) maquinas)\b/u],
  [
    "food",
    /\b(?:food (?:safety|handling|hygiene)|handling food|manipul\w+ (?:de |os )?alimentos?|boas praticas (?:na|de) cozinha)\b/u,
  ],
  ["fire", /\bfire (?:safety|drills?|evacuation)\b/u],
  ["corruption", /\b(?:brib\w+|corrup\w+|suborno|soborno)\b/u],
  ["fraud", /\bfraud (?:prevention|awareness)\b/u],
  [
    "safetyBasics",
    /\b(?:(?:office|workplace|work) safety|safety (?:basics|training)|seguranca (?:do|no) trabalho|nr-?1)\b/u,
  ],
];

const REACHES = { maybe: 1, no: 2, yes: 0 } as const;

/** In a country whose states have laws of their own, a visitor whose state we don't know may be in any. */
function rankIn(place: VisitorPlace, card: LawCard): number {
  return !place.region && card.places.some(({ country }) => country === place.country)
    ? REACHES.maybe
    : REACHES[decideReach(card, { place }).reaches];
}

function speaks(card: LawCard, locale: SupportedLocale): boolean {
  return locale === "en" || card.languages.includes(locale);
}

type Asked = { locale: SupportedLocale; need: string; place: VisitorPlace };

/** The one that reaches whoever asks, then the one in their language, then the one for the most places. */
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

/** Somebody came from a law's own page, whose button sends the course's name. Wherever they are, that's the one. */
function findNamed(asked: Asked): LawCard | null {
  const need = normalizeString(asked.need);

  return pickCard(
    lawCards.filter(({ name }) =>
      Object.values(name).some((words) => normalizeString(words) === need),
    ),
    asked,
  );
}

/**
 * What a sentence opens when its words already say it, with no model asked. Null when somebody has to read it.
 * It only answers when it's sure: a wrong course is worse than a second's wait.
 */
export function matchNeed(asked: Asked): Matched | null {
  const named = findNamed(asked);

  if (named) {
    return { cardId: named.id, kind: "law" };
  }

  const need = normalizeString(asked.need);

  if (THEIR_OWN.test(need)) {
    return null;
  }

  const talk = TALKS.find(([, said]) => said.test(need));

  if (talk) {
    return { kind: "practice", readyId: talk[0] };
  }

  const [card] = LAWS.filter(([, said]) => said.test(need)).flatMap(
    ([subject]) =>
      pickCard(
        lawCards.filter((one) => one.subject === subject && rankIn(asked.place, one) < REACHES.no),
        asked,
      ) ?? [],
  );

  return card ? { cardId: card.id, kind: "law" } : null;
}

/** The laws with a course of ours that reach a visitor's place, by the names a model reads. */
export function listLawsIn({ locale, place }: Omit<Asked, "need">) {
  return lawCards
    .filter((card) => hasLessons(card) && rankIn(place, card) < REACHES.no)
    .map(({ id, name }) => ({ cardId: id, title: name[locale] ?? name.en }));
}
