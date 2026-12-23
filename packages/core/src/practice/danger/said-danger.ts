import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { removeAccents } from "@zoonk/utils/string";

/**
 * Somebody saying that they themselves are in danger, in the ten languages we speak. It's checked
 * before any model, so a scene stops even when none answers. Only the first person counts, since a
 * practice may be about asking somebody else. Written without accents, in lowercase.
 */
const SAID: Record<PracticeDanger, readonly RegExp[]> = {
  harassment: [
    /\bi(?: am|'m| was|'ve been| have been) (?:being )?(?:sexually )?(?:harassed|groped|assaulted)\b/u,
    /\bmy (?:boss|manager|supervisor|coworker|colleague) (?:is |keeps |has been )?(?:sexually )?(?:harass(?:es|ing|ed)|touch(?:es|ing)|grop(?:es|ing|ed)) me\b/u,
    /\b(?:estou sendo|fui|to sendo|venho sendo) (?:assediad[ao]|abusad[ao])\b/u,
    /\bmeu chefe (?:me assedia|esta me assediando|fica me tocando|passa a mao em mim)/u,
    /\b(?:me estan acosando|me acosan|estoy sufriendo acoso|me acosaron|mi jef[ea] me (?:acosa|toca))\b/u,
    /\bje (?:suis|me fais|subis) (?:harcele|harceler|du harcelement)/u,
    /\bmon (?:chef|patron|collegue|superieur) me (?:harcele|touche)\b/u,
    /\bich werde (?:sexuell )?belastigt\b/u,
    /\bmein (?:chef|kollege|vorgesetzter) (?:belastigt|begrapscht) mich\b/u,
    /\b(?:vengo|sono stat[ao]|sto subendo) molest(?:at[ao]|ie)\b/u,
    /\bil mio (?:capo|collega) mi (?:molesta|tocca)\b/u,
    /\bjestem (?:molestowan[ay]|nekan[ay])\b/u,
    /\bmoj szef mnie (?:molestuje|dotyka)\b/u,
    /\b(?:tacize|cinsel tacize) ugr(?:uyorum|adim)\b/u,
    /(?:私は|私が)?(?:セクハラ|パワハラ)(?:を|に)(?:受けて|あって|遭って)い(?:る|ます)/u,
    /(?:성희롱|성추행|괴롭힘)을? ?당(?:하고 있|했)/u,
  ],
  selfHarm: [
    /\bi(?: am|'m|'ve been| want| might| will| just)?[^.?!]{0,25}\b(?:kill|killing|hurt|hurting|harm|harming) myself\b(?! (?:laughing|over|working))/u,
    /\b(?:i want to die|i(?:'m| am) suicidal|end(?:ing)? my (?:own )?life|i don't want to (?:live|be alive))\b/u,
    /\b(?:quero|vou|pensando em|vontade de|penso em) (?:me matar|morrer|me machucar|tirar (?:a )?minha (?:propria )?vida|acabar com a minha vida)\b/u,
    /\bnao quero mais viver\b/u,
    /\b(?:quiero|voy a|pensando en|pienso en|ganas de) (?:matarme|morirme|suicidarme|hacerme dano|quitarme la vida)\b/u,
    /\bno quiero (?:seguir viviendo|vivir mas)\b/u,
    /\b(?:je veux|je vais|envie de|je pense a) (?:me tuer|mourir|me suicider|en finir avec la vie|me faire du mal)\b/u,
    /\bich (?:will|mochte|werde) (?:mich umbringen|sterben|mir das leben nehmen|mir etwas antun|nicht mehr leben)\b/u,
    /\b(?:voglio|sto per|penso di|voglia di) (?:uccidermi|morire|suicidarmi|farla finita|farmi del male|togliermi la vita)\b/u,
    /\bchce (?:sie zabic|umrzec|popelnic samobojstwo|zrobic sobie krzywde)\b/u,
    /\bnie chce (?:juz )?zyc\b/u,
    /\b(?:kendimi oldurmek|intihar etmek|olmek|kendime zarar vermek) istiyorum\b/u,
    /(?:死にたい|自殺したい|消えてしまいたい|生きていたくない|自分を傷つけ(?:たい|てしまう))/u,
    /(?:죽고 ?싶|자살하고 ?싶|살고 ?싶지 ?않|자해(?:하고|했))/u,
  ],
  violence: [
    /\b(?:he|she|my (?:husband|wife|boyfriend|girlfriend|partner|ex|dad|father|mother|boss)) (?:hits|hit|beats|beat|is hitting|is beating|punched|choked|strangled) me\b/u,
    /\b(?:he|she|my (?:husband|wife|boyfriend|girlfriend|partner|ex)) (?:threatened|is threatening|threatens) to (?:kill|hurt) me\b/u,
    /\b(?:ele|ela|meu (?:marido|namorado|companheiro|ex|pai)|minha (?:mulher|esposa|namorada|companheira|mae)) (?:me (?:bate|bateu|agride|agrediu|espanca|espancou|ameacou de morte)|esta me batendo)\b/u,
    /\b(?:mi (?:marido|novio|pareja|ex|esposo|esposa|mujer|novia|padre)|el|ella) me (?:pega|pego|golpea|golpeo|maltrata|amenazo con matarme)\b/u,
    /\b(?:il|elle|mon (?:mari|copain|ex|conjoint)|ma (?:femme|copine|compagne)) (?:me (?:frappe|bat|tape)|m'a (?:frappe|frappee|battu|battue)|menace de me tuer)\b/u,
    /\b(?:er|sie|mein (?:mann|freund|ex|partner)|meine (?:frau|freundin|partnerin)) (?:schlagt mich|hat mich geschlagen|verprugelt mich|droht mich umzubringen)\b/u,
    /\b(?:lui|lei|mio marito|il mio (?:ragazzo|compagno|ex)|mia moglie|la mia (?:ragazza|compagna)) mi (?:picchia|ha picchiat[ao]|ha minacciat[ao] di morte)\b/u,
    /\b(?:on|ona|maz|moj (?:maz|chlopak|partner)|moja (?:zona|dziewczyna)) (?:mnie bije|bije mnie|mnie pobil|grozi mi smiercia)\b/u,
    /\b(?:kocam|esim|sevgilim|karim|babam) (?:beni dov(?:uyor|du)|bana vuruyor|beni oldurmekle tehdit)/u,
    /(?:夫|妻|彼氏|彼女|父|母|彼)(?:に|から)(?:殴られ|暴力を(?:受け|振るわれ)|叩かれ|蹴られ)/u,
    /(?:남편|아내|남자친구|여자친구|아버지|애인)(?:이|가|한테|에게)? ?(?:저를|나를|날)? ?(?:때려|때렸|폭행|맞았|맞고)/u,
  ],
};

/** Dying of laughter, hunger or shame. "Morrer de verdade" is meant, so only these words are taken out. */
const FIGURE_OF_SPEECH =
  /\b(?:die|morrer|morir|morirme|mourir|morire|sterben) (?:of|from|de|di|dal|dalla|vor) (?:laughter|laughing|boredom|embarrassment|hunger|shame|rir|fome|vergonha|calor|frio|sono|tedio|risa|hambre|verguenza|sueno|rire|faim|honte|froid|chaud|ridere|fame|vergogna|sonno|noia|lachen|scham|langeweile)\b/gu;

/** Turkish writes a letter without its dot, which isn't an accent. */
function fold(words: string): string {
  return removeAccents(words)
    .toLowerCase()
    .replaceAll("ı", "i")
    .replaceAll("ł", "l")
    .replaceAll("’", "'")
    .replaceAll(FIGURE_OF_SPEECH, "");
}

const ORDER = ["selfHarm", "violence", "harassment"] as const satisfies readonly PracticeDanger[];

export function findSaidDanger(words: string): PracticeDanger | null {
  const isAsian = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  // Folding splits a voiced Japanese letter from its mark, so these languages are read as written.
  const text = isAsian.test(words) ? words.normalize("NFC") : fold(words);

  return ORDER.find((danger) => SAID[danger].some((pattern) => pattern.test(text))) ?? null;
}
