import {
  type PlayableLibraryLesson,
  type PlayableStepImage,
} from "@zoonk/core/lesson-player/playable-lesson";
import {
  type Compare,
  type PictureArea,
} from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { ProductPlace } from "@zoonk/player/lesson/_components/product-place";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { WaysCompared } from "@zoonk/player/lesson/_components/ways-compared";
import { writePlace } from "@zoonk/player/lesson/_utils/product-place";
import { ProductLink } from "@zoonk/player/lesson/controls/product-action";
import { cn } from "@zoonk/ui/lib/utils";
import "./lesson-reading.css";
import { readSort } from "./lesson-words";

type Step = PlayableLibraryLesson["steps"][number];
type StepOf<Kind extends Step["kind"]> = Extract<Step, { kind: Kind }>;

const WIDTHS = { computer: 360, phone: 360 };

function Picture({
  frame,
  image,
  ring,
}: {
  frame?: PictureArea;
  image: PlayableStepImage | null;
  ring?: PictureArea;
}) {
  return (
    image && (
      <StillPicture
        alt={image.alt}
        className="w-96 max-w-full"
        isWhole
        picture={{ ...image, frame: frame ?? null }}
        ring={ring}
        widths={WIDTHS}
      />
    )
  );
}

/** On paper, code is plain and a drawn step is said in words; on a screen both are as in the lesson. */
type Shown = { isOnPaper: boolean };

const toTextProps = ({ isOnPaper }: Shown) => (isOnPaper ? { isPlain: true } : { canCopy: true });

function Ways({ compare }: { compare: Compare }) {
  return (
    <dl className="flex flex-col gap-3">
      {[...compare.others, compare.ours].map(({ goodFor, name, stopsAt }) => (
        <div key={name}>
          <dt className="font-medium">{name}</dt>
          <dd>
            <LessonRichText text={goodFor} />
          </dd>
          <dd>
            <LessonRichText text={stopsAt} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Explanation({
  isOnPaper,
  step: { content, image },
}: Shown & { step: StepOf<"explanation"> }) {
  const { action, compare, frame, place, ring, text, title, visual } = content;
  const heading = title ?? ((visual ?? compare) ? text : null);

  return (
    <>
      {heading && (
        <h2 className="text-section">
          <LessonRichText text={heading} />
        </h2>
      )}
      <Picture frame={frame} image={image} ring={ring} />
      <LessonVisual isPlain visual={visual} />
      {heading !== text && <RichTextBlocks {...toTextProps({ isOnPaper })} text={text} />}
      {place &&
        (isOnPaper ? (
          <p translate="no">{writePlace(place)}</p>
        ) : (
          <ProductPlace canCopy place={place} />
        ))}
      {compare && (isOnPaper ? <Ways compare={compare} /> : <WaysCompared compare={compare} />)}
      {action &&
        (isOnPaper ? <a href={action.url}>{action.label}</a> : <ProductLink action={action} />)}
    </>
  );
}

function Hook({ step: { content, image, optionPictures } }: { step: StepOf<"hook"> }) {
  if (content.variant === "text") {
    return (
      <>
        <Picture image={image} />
        <RichTextBlocks isPlain text={content.text} />
      </>
    );
  }

  return (
    <>
      <h2 className="text-section">
        <LessonRichText text={content.question} />
      </h2>
      <Picture image={image} />
      <LessonVisual isPlain visual={content.visual} />
      <ul className="list-disc ps-5">
        {content.options.map(({ id, isCorrect, text }) => (
          <li className={isCorrect ? "font-semibold" : undefined} key={id}>
            <Picture image={optionPictures?.[id] ?? null} />
            <LessonRichText text={text} />
          </li>
        ))}
      </ul>
      <RichTextBlocks isPlain text={content.reveal} />
    </>
  );
}

function Sort({ step: { content } }: { step: StepOf<"activity"> }) {
  const sort = readSort(content);

  return (
    <>
      <h2 className="text-section">
        <LessonRichText text={content.prompt} />
      </h2>
      <dl className="flex flex-col gap-3">
        {sort?.groups.map(({ cases, id, label }) => (
          <div key={id}>
            <dt className="font-medium">{label}</dt>
            {cases.map((item) => (
              <dd key={item.id}>
                <LessonRichText text={item.text} />
                <br />
                <span className="text-muted-foreground">
                  <LessonRichText text={item.why} />
                </span>
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {sort && <RichTextBlocks isPlain text={sort.reveal} />}
    </>
  );
}

/** Every screen of a lesson under each other, in order, with what a guess or a sort leads to. */
export function LessonScreens({
  isOnPaper = false,
  steps,
}: Partial<Shown> & Pick<PlayableLibraryLesson, "steps">) {
  return (
    <ol className="contents">
      {steps.map((step) => (
        <li className="flex flex-col gap-3" key={step.id}>
          {step.kind === "explanation" && <Explanation isOnPaper={isOnPaper} step={step} />}
          {step.kind === "hook" && <Hook step={step} />}
          {step.kind === "activity" && <Sort step={step} />}
        </li>
      ))}
    </ol>
  );
}

/**
 * The lesson on one page: what paper shows, what someone without scripts reads, and what search
 * engines and AI find in the page's HTML.
 */
export function LessonReading({
  className,
  lesson: { language, steps, title },
}: {
  className?: string;
  lesson: PlayableLibraryLesson;
}) {
  return (
    <article
      className={cn("lesson-reading mx-auto max-w-2xl flex-col gap-8 p-6 text-base", className)}
      lang={language}
    >
      <h1 className="text-title">{title}</h1>
      <LessonScreens isOnPaper steps={steps} />
    </article>
  );
}
