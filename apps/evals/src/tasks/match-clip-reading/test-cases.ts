import { type TestCase } from "@/lib/types";

export type MatchReadingInput = {
  heard: string;
  language: string;
  text: string;
  wanted: { ipa?: string; romanization?: string };
};

export type MatchReadingExpected = { matches: boolean };

function matchCase(
  id: string,
  matches: boolean,
  input: MatchReadingInput,
): TestCase<MatchReadingExpected, MatchReadingInput> {
  return { expected: { matches }, id, userInput: input };
}

const OVERHEAD_ADVERB = { ipa: "oʊvərˈhɛd" };
const OVERHEAD_NOUN = { ipa: "ˈoʊvərhɛd" };

/** Heard in real clips by `check-clip-reading`, told only the spelling (26 Dec 2026). */
export const TEST_CASES: TestCase<MatchReadingExpected, MatchReadingInput>[] = [
  matchCase("en-overhead-adverb", true, {
    heard: "ˌoʊvɚˈhɛd",
    language: "en",
    text: "overhead",
    wanted: OVERHEAD_ADVERB,
  }),
  matchCase("en-overhead-adverb-as-noun", false, {
    heard: "ˈoʊvɚˌhɛd",
    language: "en",
    text: "overhead",
    wanted: OVERHEAD_ADVERB,
  }),
  matchCase("en-overhead-noun", true, {
    heard: "ˈoʊvərˌhɛd",
    language: "en",
    text: "overhead",
    wanted: OVERHEAD_NOUN,
  }),
  matchCase("en-overhead-noun-as-adverb", false, {
    heard: "ˌoʊvərˈhɛd",
    language: "en",
    text: "overhead",
    wanted: OVERHEAD_NOUN,
  }),
  matchCase("en-update-noun", true, {
    heard: "ˈʌpˌdeɪt",
    language: "en",
    text: "update",
    wanted: { ipa: "ˈʌpdeɪt" },
  }),
  matchCase("en-update-verb-as-noun", false, {
    heard: "ˈʌpdeɪt",
    language: "en",
    text: "update",
    wanted: { ipa: "ʌpˈdeɪt" },
  }),
  matchCase("en-increase-verb", true, {
    heard: "ɪnˈkʰɹiːs",
    language: "en",
    text: "increase",
    wanted: { ipa: "ɪnˈkris" },
  }),
  matchCase("en-increase-noun-as-verb", false, {
    heard: "ɪnˈkɹiːs",
    language: "en",
    text: "increase",
    wanted: { ipa: "ˈɪnkris" },
  }),
  matchCase("en-address-noun-as-verb", false, {
    heard: "əˈdɹɛs",
    language: "en",
    text: "address",
    wanted: { ipa: "ˈædrɛs" },
  }),
  matchCase("en-record-noun", true, {
    heard: "ˈɹɛkɚd",
    language: "en",
    text: "record",
    wanted: { ipa: "ˈrɛkərd" },
  }),
  matchCase("en-record-verb", true, {
    heard: "ɹɪˈkʰɔːɹd",
    language: "en",
    text: "record",
    wanted: { ipa: "rɪˈkɔrd" },
  }),
  matchCase("en-lead-verb", true, {
    heard: "[liːd]",
    language: "en",
    text: "lead",
    wanted: { ipa: "ˈlid" },
  }),
  matchCase("en-lead-metal-rough", true, {
    heard: "ləd",
    language: "en",
    text: "lead",
    wanted: { ipa: "ˈlɛd" },
  }),
  matchCase("en-lead-metal-as-verb", false, {
    heard: "liːd",
    language: "en",
    text: "lead",
    wanted: { ipa: "ˈlɛd" },
  }),
  matchCase("en-lives-verb-as-noun", false, {
    heard: "laɪvz",
    language: "en",
    text: "lives",
    wanted: { ipa: "ˈlɪvz" },
  }),
  matchCase("it-ancora-still", true, {
    heard: "aŋˈkoːra",
    language: "it",
    text: "ancora",
    wanted: { ipa: "aŋˈkora" },
  }),
  matchCase("it-ancora-still-as-anchor", false, {
    heard: "ˈaŋkora",
    language: "it",
    text: "ancora",
    wanted: { ipa: "aŋˈkora" },
  }),
  matchCase("pt-gosto-verb", true, {
    heard: "ˈɡɔʃtu",
    language: "pt",
    text: "gosto",
    wanted: { ipa: "ˈɡɔstu" },
  }),
  matchCase("pt-gosto-verb-as-noun", false, {
    heard: "ˈɡostu",
    language: "pt",
    text: "gosto",
    wanted: { ipa: "ˈɡɔstu" },
  }),
  matchCase("zh-hang", true, {
    heard: "xɑ̌ŋ",
    language: "zh",
    text: "行",
    wanted: { romanization: "háng" },
  }),
  matchCase("zh-hang-bracketed", true, {
    heard: "[xɑ̌ŋ]",
    language: "zh",
    text: "行",
    wanted: { ipa: "xɑŋ˧˥" },
  }),
  matchCase("it-venti-twenty", true, {
    heard: "ˈventi",
    language: "it",
    text: "venti",
    wanted: { ipa: "ˈventi" },
  }),
  matchCase("it-venti-twenty-as-winds", false, {
    heard: "ˈvɛnti",
    language: "it",
    text: "venti",
    wanted: { ipa: "ˈventi" },
  }),
  matchCase("en-use-it-to", true, {
    heard: "juːz ɪt tuː",
    language: "en",
    text: "use it to",
    wanted: { ipa: "ˈjuzɪttə" },
  }),
  matchCase("pt-gosto-noun", true, {
    heard: "ˈɡoʃtu",
    language: "pt",
    text: "gosto",
    wanted: { ipa: "ˈɡostu" },
  }),
  matchCase("zh-xing-as-hang", false, {
    heard: "xɑŋ˧˥",
    language: "zh",
    text: "行",
    wanted: { romanization: "xíng" },
  }),
  matchCase("zh-hao-fourth-tone", true, {
    heard: "xaʊ˥˩",
    language: "zh",
    text: "好",
    wanted: { romanization: "hào" },
  }),
  matchCase("zh-hao-fourth-tone-as-third", false, {
    heard: "xaʊ˨˩˦",
    language: "zh",
    text: "好",
    wanted: { romanization: "hào" },
  }),
];
