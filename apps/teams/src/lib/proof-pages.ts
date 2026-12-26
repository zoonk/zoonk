import "server-only";
import { type listEveryProof, type listSignedWords } from "@zoonk/core/teams/data/take-out";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type z } from "zod";
import { isOnlySigned } from "./record-kind";

type SignedText = NonNullable<z.output<typeof listSignedWords.output>["text"]>;
type Proof = z.output<typeof listEveryProof.output>["proofs"][number];

/** Black on white, on a screen and on paper, with nothing to load: it opens years from now, without us. */
const STYLE = `
body{margin:0;color:#18181b;background:#fff;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main{max-width:46rem;margin:0 auto;padding:3rem 1.5rem}
section{padding:0 0 4rem}
h1{margin:0;font-size:1.75rem;line-height:1.2;letter-spacing:-.02em}
h2{margin:0;font-size:1.0625rem;line-height:1.35}
p{margin:.25rem 0 0}
.quiet{color:#71717a;font-size:.875rem}
article{margin-top:1.75rem;padding-top:1.25rem;border-top:1px solid #e4e4e7;break-inside:avoid}
dl{display:grid;grid-template-columns:11rem 1fr;gap:.375rem 1rem;margin:.75rem 0 0;font-size:.875rem}
dt{color:#71717a}
dd{margin:0;overflow-wrap:anywhere}
.words{max-width:38rem;margin-top:.75rem;white-space:pre-line}
svg{display:block;width:180px;height:60px}
@media (max-width:32rem){dl{grid-template-columns:1fr;gap:0}dd{margin-bottom:.5rem}}
@media print{main{max-width:none;padding:0}section{padding:0;break-after:page}section:last-child{break-after:auto}}
`;

function draw(path: string): string {
  return `<svg viewBox="0 0 360 120" role="img" aria-hidden="true"><path d="${escapeHtml(path)}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
}

async function getSignedTextWords(locale: SupportedLocale) {
  const t = await getExtracted({ locale });
  const names = new Intl.DisplayNames([getFormattingLocale(locale)], { type: "language" });

  const textName = (number: number) =>
    t({
      description:
        "Over the exact words of a lesson or a policy. A record says which text somebody was shown by this number.",
      message: "Text {number, number}",
      values: { number },
    });

  const signedHow = {
    drawn: t("By hand on a screen"),
    paper: t("On paper"),
    tap: t("With a tap"),
    typed: t("With their typed name"),
  };

  return {
    nameText: ({ language, number, title }: SignedText) =>
      `${textName(number)}. ${[title, names.of(language) ?? language].filter(Boolean).join(", ")}`,
    /** With the number of the text they signed. */
    sayHow: ({ signed, signedText }: Proof) =>
      signed &&
      [signedHow[signed.how], signedText && textName(signedText)].filter(Boolean).join(". "),
    signedWords: t({
      description:
        "Over the exact words of each policy a company asked its people to sign, such as a code of conduct, after the records of who signed.",
      message: "What they were asked to sign, word for word",
    }),
  };
}

export async function getProofPageWords(locale: SupportedLocale) {
  const [t, signedText] = await Promise.all([getExtracted({ locale }), getSignedTextWords(locale)]);
  const names = new Intl.DisplayNames([getFormattingLocale(locale)], { type: "language" });

  const day = (isoDate: string | null) =>
    isoDate ? formatIsoDate({ isoDate, locale, today: isoDate, year: "always" }) : null;

  const ways: Record<string, string> = {
    apple: "Apple",
    google: "Google",
    otp: t({
      description: "How somebody signed in: with a code sent to their email.",
      message: "Email code",
    }),
  };

  const from: Record<Proof["source"], string> = {
    beforeZoonk: t({
      description: "What a record of training shows: it's from before the company used Zoonk.",
      message: "From before Zoonk",
    }),
    elsewhere: t({
      description: "What a record of training shows: a certificate from another school.",
      message: "Taught elsewhere",
    }),
    here: t({
      description: "What a record of training shows, about a course finished here.",
      message: "Every lesson finished here",
    }),
    inPerson: t({
      description: "Beside a training that a person has to teach, never a screen.",
      message: "Taught in person",
    }),
  };

  const onlySigned = t({
    description:
      "What a record of training shows, about a document somebody read and signed on a screen, such as a code of conduct.",
    message: "Read and signed here",
  });

  const toShown = (proof: Proof) => {
    if (proof.source === "here" && proof.taught?.by) {
      return from.inPerson;
    }

    return isOnlySigned(proof) ? onlySigned : from[proof.source];
  };

  const listFacts = (proof: Proof): [string, string | null][] => {
    const { confirmedBy, corrected, language, passed, signed, taught } = proof;

    return [
      [
        t({
          description: "[completion-status] Over the days people finished a training.",
          id: "studyItemDone",
          message: "Done",
        }),
        day(proof.doneOn),
      ],
      [
        t({ description: "Over the days a training is good until.", message: "Good until" }),
        day(proof.validUntil),
      ],
      [
        t({
          description:
            "[law-label] Beside the name of the law a training was for, such as “Labor Law 201-g”.",
          message: "Law",
        }),
        proof.law,
      ],
      [t("What it shows"), toShown(proof)],
      [
        t({
          description: "Label of a field: the person who taught a training in a room.",
          message: "Taught by",
        }),
        taught?.by ?? null,
      ],
      [
        t({
          description: "Label of a field: the room or address where a training happened.",
          message: "Taught at",
        }),
        [taught?.at, day(taught?.on ?? null)].filter(Boolean).join(", ") || null,
      ],
      [
        t({
          description: "[step-kind] Over whether people passed a training's test.",
          id: "trainingTest",
          message: "Test",
        }),
        passed
          ? t({ description: "Beside somebody who passed a course's test.", message: "Passed" })
          : null,
      ],
      [
        t({ description: "Over how and when people signed a training.", message: "Signed" }),
        [day(signed?.on ?? null), signedText.sayHow(proof)].filter(Boolean).join(". "),
      ],
      [
        t({
          description: "Before the day the photo of a sheet signed on paper was sent to us.",
          message: "Photo added",
        }),
        day(proof.sheetCameOn),
      ],
      [
        t({
          description: "[language-label] Over the language somebody took a training in.",
          message: "Language",
        }),
        language && (names.of(language) ?? language),
      ],
      [
        t({
          description: "Over how people signed in to take a training, such as Google.",
          message: "Logged in with",
        }),
        proof.signedInWith && (ways[proof.signedInWith] ?? proof.signedInWith),
      ],
      [
        t({ description: "Who at the company said a certificate counts.", message: "Checked by" }),
        confirmedBy,
      ],
      [t({ description: "What was wrong in a record.", message: "Corrected" }), corrected],
      [t({ description: "The code on a certificate.", message: "Code" }), proof.code],
    ];
  };

  return {
    listFacts,
    madeOn: (isoDate: string) =>
      t({
        description: "The day a file of training records was made.",
        message: "Made on {day}",
        values: { day: day(isoDate) ?? "" },
      }),
    ...signedText,
    shows: t({
      description: "Over records of training, for a government inspector.",
      message:
        "Each line says what was kept. How somebody was logged in shows that their account finished the course, not who was looking at the screen.",
    }),
    title: (company: string) =>
      t({
        description: "Title of proof of training. {company} is a company's name.",
        message: "{company}, training records",
        values: { company },
      }),
  };
}

type Words = Awaited<ReturnType<typeof getProofPageWords>>;

export function startProofPages({
  locale,
  title,
}: {
  locale: SupportedLocale;
  title: string;
}): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main>`;
}

export const PROOF_PAGES_END = "</main></body></html>";

function writeRecord(proof: Proof, { listFacts }: Words): string {
  const facts = listFacts(proof)
    .filter((fact): fact is [string, string] => Boolean(fact[1]))
    .map(([name, value]) => `<dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd>`)
    .join("");

  return `<article><h2>${escapeHtml(proof.title)}</h2><dl>${facts}</dl>${proof.drawing ? draw(proof.drawing) : ""}</article>`;
}

export function writePersonPage(
  proofs: readonly Proof[],
  { madeOn, title, words }: { madeOn: string; title: string; words: Words },
): string {
  const [first] = proofs;

  return first
    ? `<section><h1>${escapeHtml(first.name)}</h1><p class="quiet">${escapeHtml([first.number, title, words.madeOn(madeOn)].filter(Boolean).join(" · "))}</p><p class="quiet">${escapeHtml(words.shows)}</p>${proofs.map((proof) => writeRecord(proof, words)).join("")}</section>`
    : "";
}

export function startSignedWords({ signedWords }: Words): string {
  return `<section><h1>${escapeHtml(signedWords)}</h1>`;
}

export const SIGNED_WORDS_END = "</section>";

export function writeSignedText(text: SignedText, { nameText }: Words): string {
  return `<article><h2>${escapeHtml(nameText(text))}</h2><p class="words" lang="${escapeHtml(text.language)}">${escapeHtml(text.words)}</p></article>`;
}
