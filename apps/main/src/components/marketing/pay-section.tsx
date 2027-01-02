import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { type Tone, em } from "@zoonk/ui/components/poster-field";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { DrawnCard } from "./poster-art";
import { type ShownPay } from "./shown-pay";

const PAY = { fontSize: "2.4em", fontWeight: 730, letterSpacing: "-0.045em" };
const OUR_SQUARE = { background: "var(--st-accent)", borderRadius: "20%" };

const BLOCK_SHAPE = 2;

const SQUARE = 0.82;
const SQUARE_CORNER = 0.16;

function PaySquares({ months }: { months: number }) {
  const columns = Math.ceil(Math.sqrt(months * BLOCK_SHAPE));
  const fullRows = Math.ceil(months / columns) - 1;
  const last = months - fullRows * columns;

  return (
    <svg
      aria-hidden="true"
      className="fill-foreground/15 w-full"
      viewBox={`0 0 ${columns} ${fullRows + 1}`}
    >
      <pattern height="1" id="pay-month" patternUnits="userSpaceOnUse" width="1">
        <rect height={SQUARE} rx={SQUARE_CORNER} width={SQUARE} />
      </pattern>
      <rect fill="url(#pay-month)" height={fullRows} width={columns} />
      <rect fill="url(#pay-month)" height="1" width={last - 1} y={fullRows} />
      <rect
        fill="var(--st-accent)"
        height={SQUARE}
        rx={SQUARE_CORNER}
        width={SQUARE}
        x={last - 1}
        y={fullRows}
      />
    </svg>
  );
}

async function PaySheet({ exam, pay: { job, months, pay, price } }: PaySheetProps) {
  const t = await getExtracted("marketing");
  const aMonth = t({ description: "After an amount of money: every month.", message: "a month" });
  const plan = "Zoonk Plus";

  return (
    <DrawnCard at={[20, 52, 580, 0]} letters={22} phone={[20, 24, 350, 0]} spoken>
      <div className="flex flex-col gap-5 p-6 leading-snug">
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <b className="text-muted-foreground w-full font-semibold">{keepDashes(job ?? exam)}</b>
          <strong className="leading-tight tabular-nums" style={PAY}>
            {pay}
          </strong>
          <span className="text-muted-foreground font-medium">{aMonth}</span>
        </p>
        <PaySquares months={months} />
        <p className="flex flex-wrap items-center gap-x-1.5">
          <i aria-hidden="true" className="size-4" style={OUR_SQUARE} />
          <b className="font-semibold">{plan}</b>
          <strong className="font-semibold">{price}</strong>
          <span className="text-muted-foreground font-medium">{aMonth}</span>
        </p>
      </div>
    </DrawnCard>
  );
}

async function NoticeLink({ url }: { url: string | null }) {
  const t = await getExtracted("marketing");

  return (
    url && (
      <a className="st-more st-idea-link" href={url} rel="nofollow noreferrer" target="_blank">
        {t({
          description:
            "Link to the official document that announces an exam and says what's on it (in Brazil, the “edital”). Use the word candidates use for it.",
          message: "Official guide",
        })}
        <ChevronRightIcon aria-hidden="true" />
      </a>
    )
  );
}

type PaySheetProps = { exam: string; pay: ShownPay };

/** Two facts at one scale. It never says one brings the other, since nobody can promise a pass. */
export async function PaySection({
  exam,
  examHref,
  flip = false,
  pay,
  tone = "mint",
}: PaySheetProps & {
  /** The example's own page; an exam's page leads to its official notice instead. */
  examHref?: ComponentProps<typeof Link>["href"];
  flip?: boolean;
  tone?: Tone;
}) {
  const t = await getExtracted("marketing");

  return (
    <IdeaField
      flip={flip}
      headline={t.rich({
        description:
          "Over the monthly pay of a job an exam leads to and Zoonk's monthly price, drawn at the same scale. Two short, parallel lines: the first is the job's pay, the second our price. Never say that one brings the other. <em> marks the second, on its own line.",
        message: "What it pays. <em>What it costs.</em>",
        values: { em },
      })}
      lead={t({
        description:
          "Under “What it pays. What it costs.”, beside a job's monthly pay and our monthly price. The pay is the one the exam's official document gives to people who start in the job.",
        message: "Starting pay before taxes, from the official guide, beside a month of Zoonk.",
      })}
      scene={
        <Scene height={720} phone={465}>
          <PaySheet exam={exam} pay={pay} />
        </Scene>
      }
      tone={tone}
    >
      {examHref ? (
        <Link className="st-more st-idea-link" href={examHref}>
          {t({
            description:
              "Link under an example of what an exam's job pays, to that exam's page. The exam's name is on the card beside it. In Portuguese such an exam is a “concurso”.",
            message: "See this exam",
          })}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      ) : (
        <NoticeLink url={pay.noticeUrl} />
      )}
    </IdeaField>
  );
}
