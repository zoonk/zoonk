import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { type Ground, getGround } from "@zoonk/learn/_components/ground";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

type Seen = CompanySees | OnlyPersonSees;

export type SeesWords = {
  onlyYou: Record<OnlyPersonSees, string>;
  onlyYouTitle: string;
  they: Record<CompanySees, string>;
  theyTitle: string;
};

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
/** Of what the company sees, in the app: the rest is a press away. */
const MOST_FIRST = 3;

/** Side by side wherever both fit, in Settings' narrower column too. */
const SIDES = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))" };

/** `theirs` is what's there of this person, where that's one thing. */
type Line = { id: Seen; theirs?: string; words: string };

function Sticker({ name }: { name: StickerName }) {
  return (
    <LessonPicture className="size-9 shrink-0" picture={getSticker(name)} size={STICKER_SIZE} />
  );
}

function Lines({ lines }: { lines: readonly Line[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {lines.map(({ id, theirs, words }) => (
        <li className="flex items-center gap-3" key={id}>
          <Sticker name={STICKERS[id]} />
          <span className="flex min-w-0 flex-col text-sm text-pretty">
            {words}
            {theirs && <span className="text-muted-foreground text-xs">{theirs}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A native `<details>`, which opens before any script. */
function MoreLines({ lines }: { lines: readonly Line[] }) {
  const t = useExtracted();

  return (
    <details className="group">
      <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 hit-area relative flex w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm outline-none select-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
        {t({
          description:
            "[more-things] Ends a short list of courses, tasks and questions: how many others there are, such as “2 more”.",
          id: "moreThings",
          message: "{count, number} more",
          values: { count: lines.length },
        })}
        <FoldChevron className="size-3.5" inline />
      </summary>
      <div className="pt-4">
        <Lines lines={lines} />
      </div>
    </details>
  );
}

function Side({
  ground,
  lines,
  mark,
  more,
  title,
}: {
  ground: Ground;
  lines: readonly Line[];
  mark: React.ReactNode;
  more?: readonly Line[];
  title: string;
}) {
  const { className, style } = getGround(ground);

  return (
    <section className={cn("flex flex-col gap-5 rounded-xl p-5", className)} style={style}>
      <h2 className="text-section flex items-center gap-3">
        {mark}
        {title}
      </h2>
      <Lines lines={lines} />
      {more && <MoreLines lines={more} />}
    </section>
  );
}

/**
 * Both sides, drawn from the list that decides what a company's pages can show at all. What stays with the person
 * comes first: it's what somebody new worries about. The public page draws these too, about no company yet and with
 * every line in sight: a page that promises to say what's seen hides none of it.
 */
export function SeesCards({
  askedByLaw,
  company,
  words: { onlyYou, onlyYouTitle, they, theyTitle },
}: {
  /** What the company said of whoever reads this. */
  askedByLaw?: string;
  /** Left out on the public page. */
  company?: { color: string | null; logo: string | null; name: string };
  words: SeesWords;
}) {
  const most = company ? MOST_FIRST : COMPANY_SEES.length;

  const seen = COMPANY_SEES.map((id): Line => ({
    id,
    theirs: id === "askedByLaw" ? askedByLaw : undefined,
    words: they[id],
  }));

  return (
    <div className="grid gap-4" style={SIDES}>
      <Side
        ground="neutral"
        lines={ONLY_PERSON_SEES.map((id) => ({ id, words: onlyYou[id] }))}
        mark={<Sticker name="fingerprint" />}
        title={onlyYouTitle}
      />
      <Side
        ground={company ? { company: company.color } : "learn"}
        lines={seen.slice(0, most)}
        mark={
          company ? (
            <CompanyMark
              className="size-9"
              color={company.color}
              logo={company.logo}
              name={company.name}
            />
          ) : (
            <Sticker name="storefront" />
          )
        }
        more={company && seen.slice(most)}
        title={theyTitle}
      />
    </div>
  );
}
