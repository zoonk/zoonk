"use client";

import { LessonPicturesProvider } from "./_components/lesson-pictures";
import { AppliedFiguresProvider } from "./steps/applied-figures";
import { LessonTutor } from "./tutor/lesson-tutor";
import { type LessonTutorConfig } from "./tutor/lesson-tutor-context";

type PicturesProps = React.ComponentProps<typeof LessonPicturesProvider>;

export function LessonPlayerServices({
  children,
  figures,
  getLessonPictures,
  onPicturesLost,
  steps,
  tutor,
}: PicturesProps & {
  figures: React.ComponentProps<typeof AppliedFiguresProvider>["initial"];
  tutor?: LessonTutorConfig;
}) {
  return (
    <AppliedFiguresProvider initial={figures}>
      <LessonTutor tutor={tutor}>
        <LessonPicturesProvider
          getLessonPictures={getLessonPictures}
          onPicturesLost={onPicturesLost}
          steps={steps}
        >
          {children}
        </LessonPicturesProvider>
      </LessonTutor>
    </AppliedFiguresProvider>
  );
}
