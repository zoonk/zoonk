import { Prose } from "@/components/content-words";
import {
  type DrawnExplanation,
  type DrawnOpening,
} from "@zoonk/core/library/drawings/drawn-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { DrawingStill } from "@zoonk/player/drawings/drawing-still";
import { SmallDrawing } from "@zoonk/player/drawings/small-drawing";
import { Badge } from "@zoonk/ui/components/badge";
import { cn } from "@zoonk/ui/lib/utils";
import Image from "next/image";
import { type DrawnReview } from "./drawn-review";

const ICON_SIZE = 28;

function DrawnIcon({ drawing, name }: { drawing: LessonDrawing; name: string }) {
  const icon = drawing.icons[name];

  return icon ? (
    <Image
      alt=""
      className="shrink-0"
      height={ICON_SIZE}
      src={icon.smallUrl}
      unoptimized
      width={ICON_SIZE}
    />
  ) : (
    <span aria-hidden="true" className="bg-muted size-7 shrink-0 rounded-md" />
  );
}

type Verdict = "right" | "wrong";

const VERDICTS: Record<Verdict, { className: string; label: string }> = {
  right: { className: "text-success-text", label: "Right" },
  wrong: { className: "text-destructive-text", label: "Not yet" },
};

/** The drawing at one moment of a screen, and what the learner reads then. */
function Moment({
  children,
  heading,
  verdict,
  words,
}: {
  children?: React.ReactNode;
  heading?: string;
  verdict?: Verdict;
  words: string;
}) {
  const tone = verdict && VERDICTS[verdict];

  return (
    <figure className="flex flex-col gap-2">
      {children}
      <figcaption className="flex flex-col gap-0.5">
        {heading && (
          <span className="font-medium">
            {tone && <span className={cn("me-1.5", tone.className)}>{tone.label}</span>}
            {heading}
          </span>
        )}
        <Prose>{words || null}</Prose>
      </figcaption>
    </figure>
  );
}

function Press({ children }: { children: string }) {
  return (
    <Badge className="self-start" variant="outline">
      {children}
    </Badge>
  );
}

function Explanation({ drawing, drawn }: { drawing: LessonDrawing; drawn: DrawnExplanation }) {
  switch (drawn.kind) {
    case "still":
      return (
        <Moment words={drawn.text}>
          <DrawingStill
            alt="What this screen shows"
            drawing={drawing}
            look={drawn.look}
            place={drawn.place}
          />
        </Moment>
      );
    case "tool":
      return (
        <>
          <Prose>{drawn.text}</Prose>
          <Moment heading={drawn.word} words={drawn.after} />
        </>
      );
    case "try": {
      const { ask, misses, other, press, start, text = "", works } = drawn;

      const after = (place: number | undefined) =>
        place === undefined ? null : (
          <DrawingStill alt="How it comes out" drawing={drawing} hasPlayed place={place} />
        );

      return (
        <>
          <Moment heading={ask} words={text}>
            <DrawingStill alt="Before the move" drawing={drawing} place={start} />
          </Moment>
          <Press>{press}</Press>
          <Moment heading={works.word} verdict="right" words={works.line}>
            {after(works.places[0])}
          </Moment>
          {misses.map((miss) => (
            <Moment
              heading={miss.word}
              key={miss.places.join(" ")}
              verdict="wrong"
              words={miss.line}
            >
              {after(miss.places[0])}
            </Moment>
          ))}
          {other && <Moment heading={other.word} verdict="wrong" words={other.line} />}
        </>
      );
    }
    case "uses":
      return (
        <>
          <Prose>{drawn.text}</Prose>
          <ul className="flex flex-col gap-2">
            {drawn.rows.map(({ does, icon, name }) => (
              <li className="flex items-start gap-2" key={name}>
                <DrawnIcon drawing={drawing} name={icon} />
                <span>
                  <span className="block font-medium">{name}</span>
                  {does}
                </span>
              </li>
            ))}
          </ul>
        </>
      );
    case "watch":
      return (
        <>
          <Moment words={drawn.text}>
            <DrawingStill alt="Before the press" drawing={drawing} place={drawn.start} />
          </Moment>
          <Press>{drawn.press}</Press>
          <Moment heading={drawn.word} words={drawn.after}>
            <DrawingStill alt="How it comes out" drawing={drawing} hasPlayed place={drawn.place} />
          </Moment>
        </>
      );
    default:
      return drawn satisfies never;
  }
}

function Opening({
  drawing,
  drawn,
  text,
}: {
  drawing: LessonDrawing;
  drawn: DrawnOpening;
  text: string;
}) {
  return (
    <>
      <ul className="flex flex-wrap gap-4">
        {drawn.pictures.map(({ icon, label }) => (
          <li className="flex items-center gap-2" key={`${icon} ${label}`}>
            <DrawnIcon drawing={drawing} name={icon} />
            {label}
          </li>
        ))}
      </ul>
      <Prose>{text}</Prose>
    </>
  );
}

/** A small copy in a room of one size, so the words beside it line up and none looks smaller than another. */
export function SmallCopy(props: React.ComponentProps<typeof SmallDrawing>) {
  return (
    <span className="flex w-37 shrink-0 justify-center">
      <SmallDrawing {...props} />
    </span>
  );
}

function Situation({
  ask,
  drawing,
  icon,
  text,
  why,
}: {
  ask?: string;
  drawing: LessonDrawing;
  icon?: string;
  text: string;
  why: string;
}) {
  return (
    <li className="flex items-start gap-2">
      <DrawnIcon drawing={drawing} name={icon ?? ""} />
      <span className="min-w-0">
        <span className="text-muted-foreground block">{ask}</span>
        <span className="block">{text}</span>
        <span className="text-muted-foreground text-compact block leading-5">{why}</span>
      </span>
    </li>
  );
}

/** The last question: each ending as small as the learner sees it, with the situations that go there. */
function Board({
  drawing,
  drawn,
  explanation,
  situations: { groups, items },
}: Extract<DrawnReview, { kind: "board" }> & { drawing: LessonDrawing }) {
  const asks = new Map(drawn.asks.map((one) => [one.itemId, one]));

  return (
    <>
      <ul className="flex flex-col gap-4">
        {drawn.endings.map(({ groupId, part, place }) => (
          <li className="flex flex-col gap-2" key={groupId}>
            <span className="flex items-center gap-3 font-medium">
              {part && <SmallCopy drawing={drawing} part={part} place={place} />}
              {groups.find(({ id }) => id === groupId)?.label}
            </span>
            <ul className="flex flex-col gap-2">
              {items
                .filter((item) => item.groupId === groupId)
                .map(({ id, text, why }) => (
                  <Situation
                    ask={asks.get(id)?.ask}
                    drawing={drawing}
                    icon={asks.get(id)?.icon}
                    key={id}
                    text={text}
                    why={why}
                  />
                ))}
            </ul>
          </li>
        ))}
      </ul>
      <Prose quiet>{explanation}</Prose>
    </>
  );
}

function DrawnBody({ drawing, screen }: { drawing: LessonDrawing; screen: DrawnReview }) {
  switch (screen.kind) {
    case "board":
      return <Board drawing={drawing} {...screen} />;
    case "explanation":
      return (
        <>
          <span className="font-medium">{screen.title}</span>
          <Explanation drawing={drawing} drawn={screen.drawn} />
        </>
      );
    case "opening":
      return <Opening drawing={drawing} drawn={screen.drawn} text={screen.text} />;
    default:
      return screen satisfies never;
  }
}

/** Every moment a learner can meet on the screen, wrong answers included, as wide as a phone at most. */
export function DrawnScreen({
  drawing,
  lang,
  screen,
}: {
  drawing: LessonDrawing | undefined;
  lang?: string;
  screen: DrawnReview;
}) {
  return drawing ? (
    <div className="flex max-w-82.5 flex-col gap-4" lang={lang}>
      <DrawnBody drawing={drawing} screen={screen} />
    </div>
  ) : (
    <p className="text-muted-foreground">Its drawing was deleted.</p>
  );
}
