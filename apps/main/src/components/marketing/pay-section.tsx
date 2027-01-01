import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene, placeStyle } from "@zoonk/ui/components/poster";
import { type Tone, em } from "@zoonk/ui/components/poster-field";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { type ShownPay } from "./shown-pay";

/** The squares' block is twice as wide as it is tall, whatever the pay. */
const BLOCK_SHAPE = 2;

const SQUARE = 0.82;
const SQUARE_CORNER = 0.16;

/** The pay as squares of one month of Plus each, the last one in our color. */
function PaySquares({ months }: { months: number }) {
  const columns = Math.ceil(Math.sqrt(months * BLOCK_SHAPE));
  const fullRows = Math.ceil(months / columns) - 1;
  const last = months - fullRows * columns;

  return (
    <svg aria-hidden="true" viewBox={`0 0 ${columns} ${fullRows + 1}`}>
      <pattern height="1" id="pay-month" patternUnits="userSpaceOnUse" width="1">
        <rect height={SQUARE} rx={SQUARE_CORNER} width={SQUARE} />
      </pattern>
      <rect fill="url(#pay-month)" height={fullRows} width={columns} />
      <rect fill="url(#pay-month)" height="1" width={last - 1} y={fullRows} />
      <rect data-plus height={SQUARE} rx={SQUARE_CORNER} width={SQUARE} x={last - 1} y={fullRows} />
    </svg>
  );
}

async function PaySheet({ exam, pay: { job, months, pay, price } }: PaySheetProps) {
  const t = await getExtracted("marketing");
  const aMonth = t({ description: "After an amount of money: every month.", message: "a month" });
  const plan = "Zoonk Plus";

  return (
    <div
      className="st-piece st-pay"
      style={placeStyle({ at: [20, 90, 580, 0], phone: [20, 24, 350, 0] })}
    >
      <p className="st-pay-job">
        <b>{keepDashes(job ?? exam)}</b>
        <strong>{pay}</strong>
        <span>{aMonth}</span>
      </p>
      <PaySquares months={months} />
      <p className="st-pay-plan">
        <i aria-hidden="true" />
        <b>{plan}</b>
        <strong>{price}</strong>
        <span>{aMonth}</span>
      </p>
    </div>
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

/**
 * Two facts at one scale: what an exam's job pays, from its official notice, and what Plus costs. It
 * never says one brings the other, since nobody can promise a pass. On a page about no exam in
 * particular it's an example, and leads to that exam's own page.
 */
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
          {exam}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      ) : (
        <NoticeLink url={pay.noticeUrl} />
      )}
    </IdeaField>
  );
}
