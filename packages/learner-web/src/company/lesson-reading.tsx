import {
  type PlayableLibraryLesson,
  type PlayableStepImage,
} from "@zoonk/core/lesson-player/playable-lesson";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { writePlace } from "@zoonk/player/lesson/_utils/product-place";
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

function Explanation({ step: { content, image } }: { step: StepOf<"explanation"> }) {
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
      {heading !== text && <RichTextBlocks isPlain text={text} />}
      {place && <p translate="no">{writePlace(place)}</p>}
      {compare && (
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
      )}
      {action && <a href={action.url}>{action.label}</a>}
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

/**
 * Every screen of a lesson on one page: what paper shows, what someone without scripts reads, and
 * what search engines and AI find in the page's HTML.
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
      <ol className="contents">
        {steps.map((step) => (
          <li className="flex flex-col gap-3" key={step.id}>
            {step.kind === "explanation" && <Explanation step={step} />}
            {step.kind === "hook" && <Hook step={step} />}
            {step.kind === "activity" && <Sort step={step} />}
          </li>
        ))}
      </ol>
    </article>
  );
}
