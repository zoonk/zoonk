"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { PickedStudent } from "./picked-student";
import { type RollCode } from "./roll-marks";
import { SavedOnPhone } from "./saved-on-phone";

export function AttendanceBar({
  code,
  isFull,
  isKeptHere,
  isTaken,
  onDone,
  onPick,
  picked,
  roll: { codes, languages },
}: {
  code: RollCode | null;
  isFull: boolean;
  /** It's on this phone and nowhere else yet. */
  isKeptHere: boolean;
  /** Somebody said "Done" before, so no marks means everyone was here. */
  isTaken: boolean;
  onDone: () => void;
  onPick: (code: RollCode) => void;
  /** Whoever was tapped last, unless a second tap brought them back. */
  picked: Roll["students"][number] | null;
  roll: Roll;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <span className="flex min-h-10 w-full min-w-0 items-center gap-2 lg:me-auto lg:w-auto lg:flex-1">
          {picked && (
            <PickedStudent
              code={code}
              codes={codes}
              key={picked.enrollmentId}
              languages={languages}
              onPick={onPick}
              student={picked}
            />
          )}
          {!picked && isKeptHere && <SavedOnPhone />}
          {!picked && !isKeptHere && (isFull || !isTaken) && (
            <span className="text-muted-foreground text-sm">
              {isTaken ? t("Everyone’s here") : t("Not taken yet")}
            </span>
          )}
        </span>
        <EnterButton className="w-full lg:w-auto" onClick={onDone} size="lg">
          {t({
            description: "[button] Ends what a person was doing and closes it.",
            message: "Done",
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

/** While the camera is open. Nothing is saved from here: it only fills in the faces. */
export function CardsBar({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <Button onClick={onCancel} size="lg" variant="outline">
          {t("Cancel")}
        </Button>
        <EnterButton onClick={onDone} size="lg">
          {t({
            description: "[button] Closes the camera and shows which students no card was seen of.",
            message: "See who’s missing",
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
