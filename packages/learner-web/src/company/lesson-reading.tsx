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
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { WatchVideo } from "@zoonk/player/lesson/_components/watch-video";
import { WaysCompared } from "@zoonk/player/lesson/_components/ways-compared";
import { WHOLE_PICTURE, pickCorner } from "@zoonk/player/lesson/_utils/picture-place";
import { ProductLink } from "@zoonk/player/lesson/controls/product-action";
import { cn } from "@zoonk/ui/lib/utils";
import "./lesson-reading.css";
import { readSort } from "./lesson-words";

type Step = PlayableLibraryLesson["steps"][number];
type StepOf<Kind extends Step["kind"]> = Extract<Step, { kind: Kind }>;

const WIDTHS = { computer: 360, phone: 360 };

function Picture({
  children,
  frame,
  image,
  ring,
}: {
  /** What lies on it. */
  children?: React.ReactNode;
  frame?: PictureArea;
  image: PlayableStepImage | null;
  ring?: PictureArea;
}) {
  return (
    image && (
      <div className="relative w-96 max-w-full">
        <StillPicture
          alt={image.alt}
          isWhole
          picture={{ ...image, frame: frame ?? null }}
          ring={ring}
          widths={WIDTHS}
        />
        {children}
      </div>
    )
  );
}

/** On paper, code is plain and nothing plays; on a screen it's as in the lesson. */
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
  about,
  isFirst,
  isOnPaper,
  step: { content, image },
}: Shown & {
  /** What the lesson is called. */
  about: string;
  isFirst: boolean;
  step: StepOf<"explanation">;
}) {
  const { action, compare, frame, ring, text, title, video, visual } = content;
  const heading = title ?? ((visual ?? compare) ? text : null);

  return (
    <>
      {heading && (
        <h2 className="text-section">
          <LessonRichText text={heading} />
        </h2>
      )}
      <Picture frame={frame} image={image} ring={ring}>
        {video && !isOnPaper && (
          <WatchVideo
            corner={pickCorner({ frame: frame ?? WHOLE_PICTURE, ring })}
            isLarge={isFirst}
            title={about}
            url={video.url}
          />
        )}
      </Picture>
      {video && isOnPaper && isFirst && <a href={video.url}>{`▶ ${about}`}</a>}
      <LessonVisual isPlain visual={visual} />
      {heading !== text && <RichTextBlocks {...toTextProps({ isOnPaper })} text={text} />}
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
  lesson: { steps, title },
}: Partial<Shown> & { lesson: Pick<PlayableLibraryLesson, "steps" | "title"> }) {
  return (
    <ol className="flex flex-col gap-9">
      {steps.map((step, index) => (
        <li
          className="flex flex-col gap-1.5 sm:grid sm:grid-cols-[1.25rem_minmax(0,1fr)] sm:gap-3"
          key={step.id}
        >
          <span aria-hidden="true" className="text-faint font-mono text-xs leading-6 tabular-nums">
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-col gap-3">
            {step.kind === "explanation" && (
              <Explanation about={title} isFirst={index === 0} isOnPaper={isOnPaper} step={step} />
            )}
            {step.kind === "hook" && <Hook step={step} />}
            {step.kind === "activity" && <Sort step={step} />}
          </div>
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
  lesson,
}: {
  className?: string;
  lesson: PlayableLibraryLesson;
}) {
  const { language, title } = lesson;

  return (
    <article
      className={cn("lesson-reading mx-auto max-w-2xl flex-col gap-8 p-6 text-base", className)}
      lang={language}
    >
      <h1 className="text-title">{title}</h1>
      <LessonScreens isOnPaper lesson={lesson} />
    </article>
  );
}
