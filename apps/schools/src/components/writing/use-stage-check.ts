"use client";

import { sendStagePhoto } from "@/lib/work/send-stage-photo";
import { type ClassStages } from "@zoonk/core/schools/writing/see-class-stages";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { removeStagePhotoAction, saveStageAction } from "./early-actions";

type Student = ClassStages["students"][number];
type Photo = Student["photo"];

/** Where a teacher is in a class's pages. The next one opens at once, and each is saved behind it. */
export function useStageCheck({
  classSubjectId,
  students,
}: Pick<ClassStages, "classSubjectId" | "students">) {
  const t = useExtracted();

  const [picked, setPicked] = useState(
    () =>
      new Map(
        students.map(({ enrollmentId, isDone, stageKey }) => [
          enrollmentId,
          isDone ? stageKey : null,
        ]),
      ),
  );

  const [photos, setPhotos] = useState(
    () => new Map<string, Photo>(students.map(({ enrollmentId, photo }) => [enrollmentId, photo])),
  );

  const [sending, setSending] = useState<readonly string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const open = students.find(({ enrollmentId }) => enrollmentId === openId);
  const isDone = ({ enrollmentId }: Student) => Boolean(picked.get(enrollmentId));

  const setStage = (id: string, stageKey: string | null) =>
    setPicked((current) => new Map(current).set(id, stageKey));

  const setPhoto = (id: string, photo: Photo) =>
    setPhotos((current) => new Map(current).set(id, photo));

  /** The next one with nothing said, going round once, or the class when that was the last. */
  const goOn = (from: Student) => {
    const place = students.indexOf(from);
    const inOrder = [...students.slice(place + 1), ...students.slice(0, place)];
    setOpenId(inOrder.find((student) => !isDone(student))?.enrollmentId ?? null);
    globalThis.scrollTo({ top: 0 });
  };

  const pick = async (student: Student, stageKey: string | null) => {
    const { enrollmentId, name } = student;
    const before = picked.get(enrollmentId) ?? null;
    setStage(enrollmentId, stageKey);

    if (stageKey) {
      goOn(student);
    }

    const { data: isSaved } = await safeAsync(() =>
      saveStageAction({ classSubjectId, enrollmentId, stageKey }),
    );

    if (!isSaved) {
      setStage(enrollmentId, before);

      showErrorToast(
        t({
          description: "A teacher's answer about a student's work didn't get through.",
          message: "{name} wasn’t saved. Check it again.",
          values: { name: name.short },
        }),
      );
    }
  };

  const sayHeld = () =>
    showErrorToast(
      t({
        description:
          "To a teacher (an adult) who tried to delete a photo while a court asked for the records.",
        message: "Your school has to keep this for now.",
      }),
    );

  const addPhoto = async ({ enrollmentId, name }: Student, [file]: File[]) => {
    if (!file) {
      return;
    }

    setSending((current) => [...current, enrollmentId]);
    const sent = await sendStagePhoto({ classSubjectId, enrollmentId, file });
    setSending((current) => current.filter((id) => id !== enrollmentId));

    if (sent === "held") {
      sayHeld();
    } else if (sent) {
      setPhoto(enrollmentId, sent);
    } else {
      showErrorToast(
        t({
          description: "A photo of what one child wrote didn't get through.",
          message: "{name}’s photo wasn’t saved. Take it again.",
          values: { name: name.short },
        }),
      );
    }
  };

  const removePhoto = async (enrollmentId: string) => {
    const before = photos.get(enrollmentId) ?? null;
    setPhoto(enrollmentId, null);

    const { data: outcome } = await safeAsync(() =>
      removeStagePhotoAction({ classSubjectId, enrollmentId }),
    );

    if (outcome !== "removed") {
      setPhoto(enrollmentId, before);
    }

    if (outcome === "held") {
      sayHeld();
    }
  };

  return {
    addPhoto,
    isDone,
    isSending: (id: string) => sending.includes(id),
    open,
    photoOf: (id: string) => photos.get(id) ?? null,
    pick,
    removePhoto,
    setOpenId,
    stageOf: (id: string) => picked.get(id) ?? null,
  };
}
