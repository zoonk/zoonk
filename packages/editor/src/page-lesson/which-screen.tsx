"use client";

import { type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { FieldError } from "@zoonk/ui/components/field";
import { FileButton } from "@zoonk/ui/components/file-button";
import { RadioGroup, RadioGroupItem } from "@zoonk/ui/components/radio-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { ImagePlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Reveal, pickRight, rightOf } from "./guess-parts";
import { fileInputProps, useTakeFiles } from "./pick-picture";
import { PictureProblemNote } from "./picture-problem";
import { type LessonPictures } from "./use-pictures";
import { type Tell } from "./use-problems";

type PictureOption = ScreenOf<"which">["options"][number];

function PictureAnswer({
  examples,
  language,
  onChange,
  onFiles,
  option: { id, isCorrect, pictureId, text },
  pictures,
  tell,
}: {
  examples: { isRight: string; isWrong: string };
  language: string;
  onChange: (change: Partial<PictureOption>) => void;
  onFiles: (files: File[]) => void;
  option: PictureOption;
  pictures: LessonPictures;
  tell: Tell;
}) {
  const t = useExtracted();
  const take = useTakeFiles(onFiles);
  const { isSending, picture, problem } = pictures.at(id, pictureId);
  const missing = tell(`options.${id}.picture`);
  const wrong = tell(`options.${id}.text`);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FileButton
        aria-label={picture ? t("Use another picture") : t("Add a picture")}
        className={cn(
          "bg-muted/30 relative flex aspect-square h-auto w-full items-center justify-center overflow-hidden rounded-xl p-0",
          !picture && "border-dashed",
          missing && "border-destructive",
        )}
        {...fileInputProps(take)}
      >
        {picture && (
          // oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device.
          <img alt="" className="size-full object-cover" src={picture.url} />
        )}
        {!picture &&
          (isSending ? (
            <Spinner aria-hidden="true" />
          ) : (
            <ImagePlusIcon aria-hidden="true" className="text-muted-foreground size-6" />
          ))}
      </FileButton>
      {/* Its own label wraps the mark and the word, so either one is pressed. */}
      <label
        className={cn(
          "min-h-control flex items-center gap-2 text-sm",
          isCorrect ? "font-medium" : "text-muted-foreground",
        )}
      >
        <RadioGroupItem value={id} />
        {t({
          description: "Marks one of two pictures as the right one.",
          message: "The right one",
        })}
      </label>
      <Textarea
        aria-invalid={wrong ? true : undefined}
        aria-label={t("What this one is")}
        autoComplete="off"
        className="min-h-control"
        lang={language}
        maxLength={PAGE_LESSON_LIMITS.optionWords}
        onChange={(event) => onChange({ text: event.target.value })}
        placeholder={isCorrect ? examples.isRight : examples.isWrong}
        value={text}
      />
      {problem && <PictureProblemNote onAgain={() => pictures.sendAgain(id)} problem={problem} />}
      {(missing ?? wrong) && <FieldError>{missing ?? wrong}</FieldError>}
    </div>
  );
}

/** Two of their pictures, one of them right, where people really get it wrong. */
export function WhichScreen({
  language,
  onChange,
  onFiles,
  pictures,
  screen,
  tell,
}: {
  language: string;
  onChange: (change: Partial<Pick<ScreenOf<"which">, "options" | "reveal">>) => void;
  /** The first goes to the answer that was pressed, and one more to the other. */
  onFiles: (optionId: string, files: File[]) => void;
  pictures: LessonPictures;
  screen: ScreenOf<"which">;
  tell: Tell;
}) {
  const t = useExtracted();
  const { options, reveal } = screen;

  const examples = {
    isRight: t({
      description: "Example of a name for the right one of two pictures of an invoice.",
      message: "Has a due date",
    }),
    isWrong: t({
      description: "Example of a name for the wrong one of two pictures of an invoice.",
      message: "No date",
    }),
  };

  return (
    <div className="flex flex-col gap-5">
      <RadioGroup
        aria-label={t("The right answer")}
        className="grid-cols-2 gap-3"
        onValueChange={(id: string) => onChange({ options: pickRight(options, id) })}
        value={rightOf(screen)}
      >
        {options.map((option) => (
          <PictureAnswer
            examples={examples}
            key={option.id}
            language={language}
            onChange={(change) =>
              onChange({
                options: options.map((row) => (row.id === option.id ? { ...row, ...change } : row)),
              })
            }
            onFiles={(files) => onFiles(option.id, files)}
            option={option}
            pictures={pictures}
            tell={tell}
          />
        ))}
      </RadioGroup>
      {tell("options") && <FieldError>{tell("options")}</FieldError>}
      <Reveal
        example={t({
          description:
            "Example of what people read once they picked between two pictures of an invoice.",
          message: "Without a date, it waits at the bottom of the pile.",
        })}
        onChange={(value) => onChange({ reveal: value })}
        tell={tell}
        value={reveal}
      />
    </div>
  );
}
