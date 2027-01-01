import { readWords } from "@/lib/read-words";
import { getSeesWords } from "@/lib/sees-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { type Ground, getGround } from "@zoonk/learn/_components/ground";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

type Seen = CompanySees | OnlyPersonSees;

const STICKERS: Record<Seen, StickerName> = {
  answers: "pencil",
  askedByLaw: "balance scale",
  email: "envelope",
  excused: "sticky note",
  face: "camera",
  given: "calendar",
  minutes: "clock",
  ownLearning: "globe",
  practice: "speech bubble",
  proof: "certificate",
  questions: "light bulb",
  sent: "hand",
  teamLevel: "pie chart",
  tests: "exam paper",
};

const STICKER_SIZE = 36;
const MOST_FIRST = 3;

/** Side by side wherever both fit, in Settings' narrower column too. */
const SIDES = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))" };

/** `theirs` is what's there of this person, where that's one thing. */
type Line = { id: Seen; theirs?: string; words: string };

function Lines({ lines }: { lines: readonly Line[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {lines.map(({ id, theirs, words }) => (
        <li className="flex items-center gap-3" key={id}>
          <LessonPicture
            className="size-9 shrink-0"
            picture={getSticker(STICKERS[id])}
            size={STICKER_SIZE}
          />
          <span className="flex min-w-0 flex-col text-sm text-pretty">
            {words}
            {theirs && <span className="text-muted-foreground text-xs">{theirs}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

async function Side({
  ground,
  lines,
  mark,
  most = lines.length,
  title,
}: {
  ground: Ground;
  lines: readonly Line[];
  mark: React.ReactNode;
  /** More of them than this are a press away. */
  most?: number;
  title: string;
}) {
  const t = await getExtracted();
  const { className, style } = getGround(ground);
  const more = lines.slice(most);

  return (
    <section className={cn("flex flex-col gap-5 rounded-xl p-5", className)} style={style}>
      <h2 className="text-section flex items-center gap-3">
        {mark}
        {title}
      </h2>
      <Lines lines={lines.slice(0, most)} />
      {more.length > 0 && (
        <QuietDisclosure
          label={t({
            description:
              "[more-things] Ends a short list of courses, tasks and questions: how many others there are, such as “2 more”.",
            id: "moreThings",
            message: "{count, number} more",
            values: { count: more.length },
          })}
        >
          <div className="pt-3">
            <Lines lines={more} />
          </div>
        </QuietDisclosure>
      )}
    </section>
  );
}

/**
 * Both sides, drawn from the list that decides what the company's pages can show at all. What stays with the person
 * comes first: it's what somebody new worries about.
 */
export async function WhatTheySee({
  askedByLaw,
  company,
  isInTheWay = false,
  line,
}: {
  /** What the company said of whoever reads this. */
  askedByLaw?: readonly LawCard["name"][];
  company: { color: string | null; logo: string | null; name: string };
  /** In front of what somebody came to learn, so the rest of it waits for a press. */
  isInTheWay?: boolean;
  line: string | null;
}) {
  const locale = await getAppLocale();
  const words = await getSeesWords({ companyName: company.name, locale });
  const said = askedByLaw?.map((name) => readWords(name, locale)).join(", ");
  const { color, logo, name } = company;

  return (
    <div className="flex flex-col gap-6">
      {line && <p className="max-w-prose whitespace-pre-line">{line}</p>}
      <div className="grid gap-4" style={SIDES}>
        <Side
          ground="neutral"
          lines={ONLY_PERSON_SEES.map((id) => ({ id, words: words.onlyYou[id] }))}
          mark={
            <LessonPicture
              className="size-9 shrink-0"
              picture={getSticker("fingerprint")}
              size={STICKER_SIZE}
            />
          }
          title={words.onlyYouTitle}
        />
        <Side
          ground={{ company: color }}
          lines={COMPANY_SEES.map((id) => ({
            id,
            ...(id === "askedByLaw" && { theirs: said }),
            words: words.they[id],
          }))}
          mark={<CompanyMark className="size-9" color={color} logo={logo} name={name} />}
          most={isInTheWay ? MOST_FIRST : undefined}
          title={words.theyTitle}
        />
      </div>
    </div>
  );
}
