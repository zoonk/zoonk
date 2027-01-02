"use client";

import { CameraView } from "@/camera/camera-view";
import { useCamera } from "@/camera/use-camera";
import { SchoolProviders } from "@/components/app/school-providers";
import { RoomCardsScreen } from "@/components/room/room-cards-screen";
import { ScanPanel } from "@/components/scan/scan-panel";
import { SheetOverlay } from "@/components/scan/sheet-overlay";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { type HeldCard, drawFilledSheet, drawRoom } from "./camera/draw-scene";
import { SceneContext } from "./camera/scene";
import { CLASS_NAME, toId, toShownName, useCast } from "./school-data";

const HELD: readonly HeldCard[] = [
  { answer: "B", at: [96, 210], number: 1, tilt: -4 },
  { answer: "B", at: [268, 180], number: 3, tilt: 5 },
  { answer: "A", at: [440, 214], number: 4, tilt: -3 },
  { answer: "B", at: [612, 176], number: 5, tilt: 4 },
  { answer: "B", at: [150, 402], number: 6, tilt: 6 },
  { answer: "D", at: [334, 384], number: 7, tilt: -5 },
  { answer: "B", at: [530, 410], number: 8, tilt: 2 },
  { answer: "B", at: [96, 610], number: 9, tilt: -3 },
  { answer: "A", at: [280, 592], number: 10, tilt: 7 },
  { answer: "B", at: [462, 618], number: 11, tilt: -6 },
  { answer: "B", at: [634, 588], number: 12, tilt: 3 },
];

/** What the class said so far, by the card's side. The two still to answer are at the end of the list. */
const SAID = [1, 1, 1, 0, 1, 1, 3, 1, 1, 0, 1, 1, 1, 2, 0, 1, 1, 3, 1, 1, 0, 1];

const toEnrollment = (index: number) => toId(index + 100);

/** One phone reads the whole class. */
export function CardsScan() {
  const { students } = useCast();
  const t = useExtracted("schoolDemo");
  const { cards, picture } = useMemo(() => drawRoom(HELD), []);

  return (
    <SchoolProviders>
      <SceneContext value={{ cards, picture }}>
        <RoomCardsScreen
          asked={{
            answers: Object.fromEntries(
              SAID.map((choice, index) => {
                const enrollmentId = toEnrollment(index);
                const at = "2027-03-11T09:20:00.000Z";

                return [
                  enrollmentId,
                  { at, choice, enrollmentId, id: enrollmentId, via: "card" as const },
                ];
              }),
            ),
            hands: [],
            isSaved: false,
            isShown: false,
            questionId: "one",
          }}
          boardButton={null}
          isTest={false}
          of={students.length}
          onBack={() => null}
          onMove={() => null}
          question={{
            context: null,
            id: "one",
            image: null,
            isTrueFalse: false,
            language: "en",
            level: 1,
            options: ["1/2", "3/4", "2/3", "4/5"],
            question: t("Which one is the same as 6/8?"),
            reason: null,
            right: 1,
            visual: null,
          }}
          students={students.map((full, index) => ({
            enrollmentId: toEnrollment(index),
            isAway: false,
            name: toShownName(full),
            number: index + 1,
            personId: toEnrollment(index),
          }))}
        />
      </SceneContext>
    </SchoolProviders>
  );
}

const PICKED = [1, 2, 0, 3, 1, 0, 1, 2, 0, 2, 3, 1, 2, 0, 1, 3, 2, 1, 0, 2];
const RIGHT = [1, 2, 0, 3, 1, 0, 1, 2, 3, 0, 3, 1, 2, 0, 1, 3, 1, 1, 0, 2];
const GOT = PICKED.filter((picked, index) => picked === RIGHT[index]).length;
const CHOICES = 4;
const OWNER = 3;
const READ = 17;

const LAYOUT = RIGHT.map((right, index) => ({
  boxHeight: null,
  choices: CHOICES,
  questionId: toId(index),
  right,
}));

const nothing = () => null;

function useFilledSheet() {
  const t = useExtracted("schoolDemo");
  const { students } = useCast();
  const name = students[OWNER] ?? "";
  const under = `${t("Ratios test")} · ${CLASS_NAME}`;

  return useMemo(
    () => drawFilledSheet({ choices: CHOICES, name, picked: PICKED, under }),
    [name, under],
  );
}

function PileCamera() {
  const { state, videoRef } = useCamera({ isOn: true });
  const { reading } = useFilledSheet();

  return (
    <CameraView
      className="size-full"
      label=""
      onRetry={() => null}
      state={state}
      videoRef={videoRef}
    >
      <SheetOverlay layouts={Object.fromEntries([["A", LAYOUT]])} reading={reading} />
    </CameraView>
  );
}

/** A phone over a pile of paper tests. */
export function PaperScan() {
  const { students } = useCast();
  const { picture } = useFilledSheet();

  return (
    <SchoolProviders>
      <SceneContext value={{ cards: null, picture }}>
        <div className="bg-background flex h-dvh flex-col overflow-hidden">
          <div className="relative min-h-0 min-w-0 flex-1">
            <PileCamera />
          </div>
          <ScanPanel
            assignmentId={toId(1)}
            hasCamera
            isReadingFile={false}
            onFiles={nothing}
            onLeave={null}
            pile={{
              asked: null,
              isAllRead: false,
              missing: [],
              onBlank: nothing,
              onForget: nothing,
              onLeaveOut: nothing,
              onOwner: nothing,
              onRow: nothing,
              onSeen: nothing,
              onStill: () => false,
              pagesOf: {},
              read: { count: READ, of: students.length },
              refused: 0,
              shown: {
                isAgain: false,
                name: toShownName(students[OWNER] ?? ""),
                pages: { of: 1, read: 1 },
                personId: toEnrollment(OWNER),
                score: { got: GOT, of: RIGHT.length },
                sheet: 4,
                waiting: 0,
              },
              stranger: null,
              unread: [],
            }}
          />
        </div>
      </SceneContext>
    </SchoolProviders>
  );
}
