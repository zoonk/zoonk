"use client";

import { LeftHandedProvider } from "../activities/play/left-handed";
import { LessonPicturesProvider } from "./_components/lesson-pictures";
import { type LessonPlayerAdapters, type PlayableLibraryLesson } from "./lesson-player-types";
import { AppliedFiguresProvider } from "./steps/applied-figures";
import { LessonTutor } from "./tutor/lesson-tutor";
import { type LessonTutorConfig } from "./tutor/lesson-tutor-context";

type PicturesProps = React.ComponentProps<typeof LessonPicturesProvider>;

export function LessonPlayerServices({
  children,
  lesson,
  adapters,
  leftHanded,
  stepId,
  onPicturesLost,
  steps,
  tutor,
}: Omit<PicturesProps, "getLessonPictures"> & {
  lesson: PlayableLibraryLesson;
  adapters: LessonPlayerAdapters;
  leftHanded?: boolean;
  stepId?: string;
  tutor?: LessonTutorConfig;
}) {
  return (
    <AppliedFiguresProvider
      initial={lesson.appliedFigures}
      pendingChangeId={lesson.pendingChangeId}
      stepId={stepId}
      read={adapters.getLessonFigures}
    >
      <LessonTutor tutor={tutor}>
        <LessonPicturesProvider
          getLessonPictures={adapters.getLessonPictures}
          onPicturesLost={onPicturesLost}
          steps={steps}
        >
          <LeftHandedProvider leftHanded={leftHanded} saveLeftHanded={adapters.saveLeftHanded}>
            {children}
          </LeftHandedProvider>
        </LessonPicturesProvider>
      </LessonTutor>
    </AppliedFiguresProvider>
  );
}
