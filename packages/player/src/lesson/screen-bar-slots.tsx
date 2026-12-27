import { MainActionSlotProvider } from "@zoonk/learn/_components/main-action-slot";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";

export function ScreenBarSlots({ children }: { children: React.ReactNode }) {
  return (
    <BottomBarBandSlot>
      <MainActionSlotProvider>{children}</MainActionSlotProvider>
    </BottomBarBandSlot>
  );
}
