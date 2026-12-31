import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type RollCode } from "./roll-marks";

/** Here, away and late are said the same everywhere. A reason goes by the school's own name for it. */
export function useCodeName(languages: Roll["languages"]): (code: RollCode | null) => string {
  const t = useExtracted();
  const language = useAppLocale();

  return (code) => {
    const everywhere: Partial<Record<RollCode["meaning"], string>> = {
      late: t({ description: "A student came to class late.", message: "Late" }),
      present: t({ description: "A student is in class.", message: "Here" }),
      unexcused: t({ description: "A student isn't in class.", message: "Away" }),
    };

    const { label, meaning = "present" } = code ?? {};
    return everywhere[meaning] ?? (label ? readName({ language, languages, name: label }) : "");
  };
}
