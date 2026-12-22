"use client";

import { createContext, use, useMemo } from "react";
import { useSavedSwitch } from "../../_utils/use-saved-switch";

export type LeftHandedSetting = {
  leftHanded?: boolean;
  /** Keeps it with the learner; without it, it holds for this page only. */
  saveLeftHanded?: (leftHanded: boolean) => Promise<boolean>;
};

type LeftHanded = ReturnType<typeof useSavedSwitch>;

const LeftHandedContext = createContext<LeftHanded>({
  change: () => Promise.resolve(),
  isOn: false,
  isSaving: false,
});

/** Whether the learner holds instruments the other way around, for every neck drawn inside. */
export function LeftHandedProvider({
  children,
  leftHanded = false,
  saveLeftHanded,
}: LeftHandedSetting & { children: React.ReactNode }) {
  const { change, isOn, isSaving } = useSavedSwitch({ initial: leftHanded, save: saveLeftHanded });
  const value = useMemo(() => ({ change, isOn, isSaving }), [change, isOn, isSaving]);
  return <LeftHandedContext value={value}>{children}</LeftHandedContext>;
}

export function useLeftHanded() {
  return use(LeftHandedContext);
}
