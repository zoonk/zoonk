/** Ways to say that a course makes a company meet the law, in every language we write. We never do. */
export const LEGAL_PROMISES = [
  /\bcomplian|\bcompl(?:y|ies)\b|\b(?:meets?|satisf(?:y|ies)|fulfils?) the (?:law|rule)/iu,
  /em conformidade|\b(?:cumpre|atende)m? (?:a|à|às) (?:lei|norma)|dentro da lei/iu,
  /\bcumpl\w* (?:con )?(?:la|las) (?:ley|leyes|normas?|normativa)|en regla/iu,
  /gesetzeskonform|rechtskonform|rechtssicher|erfüll\w* (?:das|die) (?:Gesetz|Vorgaben|Vorschrift)/iu,
  /\bconformes?(?!\p{L})|en conformité|en règle/iu,
  /\ba norma di legge|in regola|rispett\w* la (?:legge|norma)/iu,
  /zgodn\p{L}* z (?:prawem|przepisami|ustaw)/iu,
];
