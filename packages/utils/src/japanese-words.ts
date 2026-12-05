const HIRAGANA_ONLY = /^\p{Script=Hiragana}+$/u;
const ONE_KANA = /^\p{Script=Hiragana}$/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const ENDS_IN_LETTER = /[\p{L}\p{M}\p{N}]$/u;
const LONE_KANJI = /^\p{Script=Han}$/u;
const STARTS_WITH_KANJI = /^\p{Script=Han}/u;
const EDGE_PUNCTUATION = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;
const CANT_START_WORD = /^[ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶんンー]/u;

const ENDING_THEN_FINAL_PARTICLE =
  /^(?<ending>.*(?:ます|ました|ません|です|でした))(?<particle>[かねよ][^\p{L}\p{M}\p{N}]*)$/u;

const PARTICLE_THEN_KANA = /^(?<particle>[がにはを])(?<kana>[いし])$/u;
const MASU_REST = /^す[かねよ]?[^\p{L}\p{M}\p{N}]*$/u;
const ENDING_PIECE_START = /^(?:ま[すしせ]|て(?:[いくるたもは]|$))/u;
const KANA_THEN_MASU = /^\p{Script=Hiragana}ま(?:す|した|せん|しょう)/u;
const MASU_PAST_OR_NEGATIVE = /^(?:した|せん|しょう)/u;
const TE_FORM_END = /[てで]$/u;
const SOUND_CHANGE_END = /[んい]$/u;
const REQUEST = /^くだ(?:さい?)?$/u;

const HONORIFIC_PREFIXES = new Set(["お", "ご"]);
const NOUN_MODIFIERS = new Set(["この", "その", "あの", "どの"]);
const COPULAS = new Set(["です", "でした", "でしょう", "じゃ", "だ", "だった"]);

const COPULA_ENDINGS = new Map([
  ["で", /^(?:した|しょう)/u],
  ["だっ", /^た/u],
]);

const PARTICLES = new Set(
  "は が を に へ で と も の や か ね よ わ から まで より だけ など".split(" "),
);

const ENDING_PIECES = new Set(
  [
    "ま ます まし ました ませ ません ましょ ましょう せん しょう",
    "た て たら たり かっ かった ば ず",
    "ら り る れ ろ られ られる れる させ させる せる",
  ]
    .join(" ")
    .split(" "),
);

const WORD_CONTINUATIONS = new Set(
  [
    "ない なかっ なく なけれ なさい な たい たく たかっ",
    "しい しく しかっ しけれ し しま して した",
    "さん くん ちゃん さま たち",
  ]
    .join(" ")
    .split(" "),
);

type Tile = { kind: "function" | "word"; text: string };

type Placement = "function" | "join" | "word";

function lettersOf(token: string): string {
  return token.replaceAll(EDGE_PUNCTUATION, "");
}

function isEndingPiece(piece: string | undefined): boolean {
  return (
    piece !== undefined &&
    (ENDING_PIECES.has(piece) || ENDING_PIECE_START.test(piece) || CANT_START_WORD.test(piece))
  );
}

function splitEnding(token: string): string[] {
  const groups = ENDING_THEN_FINAL_PARTICLE.exec(token)?.groups;
  return groups?.ending && groups.particle ? [groups.ending, groups.particle] : [token];
}

/** "がい|ます" is "が|います": the dictionary glued a particle to the verb after it. */
function splitLeadingParticle({ next, token }: { next?: string; token: string }): string[] {
  const groups = PARTICLE_THEN_KANA.exec(token)?.groups;

  return groups?.particle && groups.kana && isEndingPiece(next)
    ? [groups.particle, groups.kana]
    : [token];
}

function joinsPiece({ last, token }: { last: string; token: string }): boolean {
  return (
    CANT_START_WORD.test(token) ||
    Boolean(COPULA_ENDINGS.get(last)?.test(token)) ||
    (last.endsWith("ま") && MASU_PAST_OR_NEGATIVE.test(token))
  );
}

/** Puts back what the dictionary cut across words ("ありま|すか" is "あります|か"). */
function repairPieces(tokens: string[]): string[] {
  return tokens.reduce<string[]>((pieces, token, index) => {
    const last = pieces.at(-1);
    const afterLetter = last !== undefined && ENDS_IN_LETTER.test(last);

    if (afterLetter && joinsPiece({ last, token })) {
      pieces[pieces.length - 1] = last + token;
      return pieces;
    }

    if (afterLetter && last.endsWith("ま") && MASU_REST.test(token)) {
      const rest = token.slice(1);
      const restHasLetters = lettersOf(rest) !== "";
      pieces[pieces.length - 1] = restHasLetters ? `${last}す` : last + token;
      pieces.push(...(restHasLetters ? [rest] : []));
      return pieces;
    }

    const next = tokens[index + 1];

    pieces.push(
      ...splitEnding(token).flatMap((piece) =>
        splitLeadingParticle({ next: next && lettersOf(next), token: piece }),
      ),
    );

    return pieces;
  }, []);
}

function continuesWord({ piece, word }: { piece: string; word: string }): boolean {
  if (REQUEST.test(piece)) {
    return TE_FORM_END.test(word);
  }

  if (piece === "さい") {
    return word.endsWith("くだ") || word.endsWith("な");
  }

  return (
    isEndingPiece(piece) ||
    KANA_THEN_MASU.test(piece) ||
    WORD_CONTINUATIONS.has(piece) ||
    ONE_KANA.test(piece) ||
    LONE_KANJI.test(word) ||
    (TE_FORM_END.test(word) && piece.startsWith("い"))
  );
}

function isParticle({
  afterWord,
  endsPhrase,
  next,
  piece,
  word,
}: {
  afterWord: boolean;
  endsPhrase: boolean;
  next?: string;
  piece: string;
  word: string;
}): boolean {
  if (piece === "で" && afterWord && SOUND_CHANGE_END.test(word)) {
    return false;
  }

  if (endsPhrase || next === undefined) {
    return true;
  }

  if (piece === "か") {
    return !HIRAGANA_ONLY.test(next) || PARTICLES.has(next) || COPULAS.has(next);
  }

  return !isEndingPiece(next);
}

function placeKana({
  endsPhrase,
  last,
  next,
  piece,
}: {
  endsPhrase: boolean;
  last: Tile;
  next?: string;
  piece: string;
}): Placement {
  const word = lettersOf(last.text);
  const afterWord = last.kind === "word";

  if (NOUN_MODIFIERS.has(word)) {
    return "word";
  }

  if (
    (piece === "でした" && word.endsWith("ません")) ||
    (piece === "だ" && afterWord && SOUND_CHANGE_END.test(word))
  ) {
    return "join";
  }

  if (COPULAS.has(piece)) {
    return "function";
  }

  if (PARTICLES.has(piece)) {
    if (isParticle({ afterWord, endsPhrase, next, piece, word })) {
      return "function";
    }

    return afterWord ? "join" : "word";
  }

  return afterWord && continuesWord({ piece, word }) ? "join" : "word";
}

function placeToken({
  last,
  next,
  token,
}: {
  last?: Tile;
  next?: string;
  token: string;
}): Placement {
  const piece = lettersOf(token);

  if (!last || !ENDS_IN_LETTER.test(last.text)) {
    return "word";
  }

  if (HIRAGANA_ONLY.test(piece)) {
    return placeKana({ endsPhrase: piece !== token, last, next, piece });
  }

  return HONORIFIC_PREFIXES.has(last.text) && STARTS_WITH_KANJI.test(piece) ? "join" : "word";
}

/**
 * A dictionary split cuts a Japanese word it doesn't know into kana ("食|べ|ま|した",
 * "ご|ざ|い|ます"). Each ending joins its word, and particles and the copula stay their own
 * ("ご飯|を|食べました", "学生|です|か"), so every tile means something.
 */
export function joinJapaneseEndings(tokens: string[]): string[] {
  if (!tokens.some((token) => KANA.test(token))) {
    return tokens;
  }

  const pieces = repairPieces(tokens);

  return pieces
    .reduce<Tile[]>((tiles, token, index) => {
      const last = tiles.at(-1);
      const next = pieces[index + 1];
      const placement = placeToken({ last, next: next && lettersOf(next), token });

      if (last && placement === "join") {
        last.text += token;
      } else {
        tiles.push({ kind: placement === "function" ? "function" : "word", text: token });
      }

      return tiles;
    }, [])
    .map((tile) => tile.text);
}
