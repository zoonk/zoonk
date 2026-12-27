import { MainActionSlotProvider } from "@zoonk/learn/_components/main-action-slot";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";

/** A screen fills its own bar from where its work is: the main action, and the result over it. */
export function ScreenBarSlots({ children }: { children: React.ReactNode }) {
  return (
    <BottomBarBandSlot>
      <MainActionSlotProvider>{children}</MainActionSlotProvider>
    </BottomBarBandSlot>
  );
}
