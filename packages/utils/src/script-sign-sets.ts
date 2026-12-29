import { getBaseLanguage } from "./languages";

/** A text's characters one by one, marks apart from the letters they sit on. */
export function listCharacters(text: string): string[] {
  return text.match(/./gsu) ?? [];
}

/** Letters a reader of Latin letters half knows already come first, then the rest as listed. */
const CYRILLIC_FIRST = "акомтевнрсух";

const CYRILLIC: Record<string, string> = {
  ba: "абвгғдҙеёжзийкҡлмнңоөпрсҫтуүфхһцчшщъыьэәюя",
  be: "абвгдеёжзійклмнопрстуўфхцчшыьэюя",
  bg: "абвгдежзийклмнопрстуфхцчшщъьюя",
  kk: "аәбвгғдеёжзийкқлмнңоөпрстуұүфхһцчшщъыіьэюя",
  ky: "абвгдеёжзийклмнңоөпрстуүфхцчшщъыьэюя",
  mk: "абвгдѓежзѕијклљмнњопрстќуфхцчџш",
  mn: "абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя",
  ru: "абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
  sr: "абвгдђежзијклљмнњопрстћуфхцчџш",
  tg: "абвгғдеёжзиӣйкқлмнопрстуӯфхҳчҷшъэюя",
  uk: "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя",
};

const ARABIC_FIRST = "ابتنم";

const ARABIC: Record<string, string> = {
  ar: "ليورسكهدفقعحشجخصطثذزضظغةىء",
  ckb: "ئپجچحخدرڕزژسشعغفڤقکگلڵوۆهەیێ",
  fa: "لیورسکهدفقعحشجخپگچژصطثذزضظغ",
  ps: "وهیېلرسشدکګپټجځچڅحخډذړزژږښصضطظعغفقڼثةۍ",
  sd: "وھيلرسشدڪکگپٻڀٿٽٺثجڄڃچڇحخڌڏڊڍذڙزصضطظعغفڦقڳڱڻء",
  ug: "ئەوۇۆۈېىيلرسشدكگڭپجچخزژغفقھۋ",
  ur: "لیورسکہدفقعحشجخپگچھٹڈڑںےژصطثذزضظغء",
};

/**
 * Every script of the Indian group puts the same sound at the same place in its Unicode block, so
 * Devanagari's letters below stand for them all, moved as far as each script's "k" is.
 */
const INDIC_K: Record<string, string> = {
  Beng: "ক",
  Deva: "क",
  Gujr: "ક",
  Guru: "ਕ",
  Knda: "ಕ",
  Mlym: "ക",
  Orya: "କ",
  Taml: "க",
  Telu: "క",
};

const INDIC = {
  consonants: "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह",
  signs: "ािीुूेैोौ्ं",
  vowels: "अआइईउऊएऐओऔ",
};

/** The south has four more consonants, and tells short "e" and "o" from long ones. */
const SOUTHERN = new Set(["Knda", "Mlym", "Taml", "Telu"]);
const INDIC_SOUTH = { consonants: "ऩऱळऴ", signs: "ॆॊ", vowels: "ऎऒ" };

/** The dot under a letter that writes a borrowed sound ("ज़", "ਸ਼"), in the scripts that use it daily. */
const NUKTA = "़";
const WITH_NUKTA = new Set(["Deva", "Guru"]);

const LETTER_OR_MARK = /[\p{L}\p{M}]/u;

/** Consonants come two at a time with a vowel sign, so every lesson has syllables to read. */
function interleave(consonants: readonly string[], signs: readonly string[]): string[] {
  const perSign = Math.max(1, Math.floor(consonants.length / Math.max(1, signs.length)));

  return [
    ...signs.flatMap((sign, index) => [
      ...consonants.slice(index * perSign, (index + 1) * perSign),
      sign,
    ]),
    ...consonants.slice(signs.length * perSign),
  ];
}

function codeOf(sign: string): number {
  return sign.codePointAt(0) ?? 0;
}

function shift(signs: string, distance: number): string[] {
  return (
    listCharacters(signs)
      .map((sign) => String.fromCodePoint(codeOf(sign) + distance))
      // One Unicode takes apart is another letter with the dot under it.
      .filter((sign) => LETTER_OR_MARK.test(sign) && sign.normalize("NFC") === sign)
  );
}

function indicSigns(script: string, letterK: string): string[] {
  const more = SOUTHERN.has(script) ? INDIC_SOUTH : { consonants: "", signs: "", vowels: "" };
  const distance = codeOf(letterK) - codeOf(INDIC.consonants);
  const nukta = WITH_NUKTA.has(script) ? NUKTA : "";

  return [
    ...interleave(
      shift(INDIC.consonants + more.consonants, distance),
      shift(INDIC.signs + more.signs + nukta, distance),
    ),
    ...shift(INDIC.vowels + more.vowels, distance),
  ];
}

const HIRAGANA =
  "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん";

/** The voicing marks ("か" to "が"), which turn whole rows into others, and the small letters. */
const VOICING_MARKS = "\u3099\u309A";

function toKatakana(hiragana: string): string {
  const distance = codeOf("ア") - codeOf("あ");

  return listCharacters(hiragana)
    .map((kana) => String.fromCodePoint(codeOf(kana) + distance))
    .join("");
}

const SMALL_HIRAGANA = "っゃゅょ";

const KANA = listCharacters(
  [
    HIRAGANA,
    VOICING_MARKS,
    SMALL_HIRAGANA,
    toKatakana(HIRAGANA),
    "ー",
    toKatakana(SMALL_HIRAGANA),
  ].join(""),
);

const SIGNS_BY_SCRIPT: Record<string, string> = {
  Armn: "աենորսմիկտլվգդյուբհշպցխթչզղճջծձքըէժռփֆօև",
  Ethi: "አነለመሰረበተከየደሀሐኀገወዘቀጸፀጠፈሠሸቸኘዐዠጀጨጰፐኸ",
  Geor: "აებიდნომლრსუვკთშხგქტცჩზყწჭპღფძჟჯჰ",
  Grek: "αοτκμειντσηρυλπγδβζφχωθξψ",
  Hebr: "שלומהאביתנרכדקעחגטספצז",
  Khmr: "កាអសុមិនរបាតទលេចគយោវពងដីឡហញខថផឈឆឃធភឋឌឍណជឹឺូួើឿៀែៃៅំះ្",
  Kore: "ㅏㅣㄴㅇㅎㄱㅗㅅㅓㅁㅜㄹㄷㅡㅂㅈㅐㅔㅕㅛㅑㅠㅊㅋㅌㅍㄲㅆㄸㅃㅉㅘㅝㅢㅚㅟㅙㅞㅖㅒ",
  Laoo: "ກາບນະມສີດຂອຫລິທຍວ່ໄປຄຸ້ງຈຕເຊູຖຜໃພຟຝແຮຢໂຣຶຽືໍັົຳ",
  Mymr: "မာကရနေတိသင်လုပ့းဘဲခဆဒဝယအျြွှီူံါဂဃစဇဈညဋဌဍဎဏထဓဖဗဟဠ",
  Sinh: "කාමනිසතලුරයෙව්පහදගොබඅචජටඩණභධෂශඛඝඟඡඤඨඪඬථඳඵඹළෆආඇඈඉඊඋඌඑඒඔඕැෑීූේෝං",
  Thai: "กานมสะดีคขอบรวัเยลปิ่หไ้ตุทงจใแชพึโำถผซฟูืห็ศธภฝณญษฉฆฎฏฐฑฒฬฮ์๊๋",
  Tibt: "ཀཁགངཅཆཇཉཏཐདནཔཕབམིེོུཙཚཛཝཞཟའཡརལཤསཧཨྱྲླ",
};

/** Scripts whose words are learned whole, a few with every chapter, and never finished. */
export const WORD_SCRIPTS: ReadonlySet<string> = new Set(["Hans", "Hant"]);

export function getScript(language: string): string {
  return new Intl.Locale(language).maximize().script ?? "Latn";
}

const LAST_BASIC_CODE_POINT = "\uFFFF";

/** A script with no list of its own: every letter and mark Unicode gives it, in Unicode's order. */
function listScriptSigns(script: string): string[] {
  const inScript = new RegExp(String.raw`^\p{Script=${script}}$`, "u");

  return Array.from({ length: codeOf(LAST_BASIC_CODE_POINT) }, (_, code) =>
    String.fromCodePoint(code),
  ).filter((sign) => inScript.test(sign) && LETTER_OR_MARK.test(sign));
}

function pickByLanguage(sets: Record<string, string>, language: string, fallback: string): string {
  return sets[getBaseLanguage(language)] ?? sets[fallback] ?? "";
}

/**
 * Every sign a reader needs to sound out anything written in the language, in the order lessons
 * teach them when a chapter's words don't decide. Null where words are learned whole instead.
 */
export function listBasicSigns(language: string): string[] | null {
  const script = getScript(language);
  const letterK = INDIC_K[script];

  if (WORD_SCRIPTS.has(script)) {
    return null;
  }

  if (letterK) {
    return indicSigns(script, letterK);
  }

  if (script === "Cyrl") {
    const letters = pickByLanguage(CYRILLIC, language, "ru");
    const known = listCharacters(CYRILLIC_FIRST).filter((letter) => letters.includes(letter));
    return [...new Set([...known, ...listCharacters(letters)])];
  }

  if (script === "Arab") {
    return [...new Set(listCharacters(ARABIC_FIRST + pickByLanguage(ARABIC, language, "ar")))];
  }

  if (script === "Jpan") {
    return KANA;
  }

  const listed = SIGNS_BY_SCRIPT[script];
  return listed ? [...new Set(listCharacters(listed))] : listScriptSigns(script);
}
