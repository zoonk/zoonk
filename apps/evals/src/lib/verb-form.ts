/** Japanese, Korean and Turkish put the verb last, so a can-do line ends in its form; an order ("してください", "하세요") doesn't. */
const CAN_DO_ENDINGS: Readonly<Record<string, RegExp>> = {
  // The e-row ending alone also fits dictionary forms like 食べる. Recognize common godan stems.
  ja: /(?:できる|出来る|られる|(?<!さ)せる|[書描解聞歩動働置引磨届]ける|[読組飲積込休頼]める|[運遊呼飛学選結]べる|[使行扱買言思歌払習違戦拾]える|[作取切測走守送乗移戻通]れる|[泳稼急]げる|[勝待持立打]てる|死ねる)$/u,
  ko: /수 있어요$/u,
  tr: /m[ae]k$/u,
};

export function findVerbFormProblems({
  language,
  texts,
}: {
  language: string | null;
  texts: readonly string[];
}): string[] {
  const ending = language ? CAN_DO_ENDINGS[language] : undefined;

  if (!ending) {
    return [];
  }

  return texts
    .filter((text) => !ending.test(text.trim().replace(/[。.!！]+$/u, "")))
    .map((text) => `"${text}" isn't worded as ${language}'s can-do form.`);
}
