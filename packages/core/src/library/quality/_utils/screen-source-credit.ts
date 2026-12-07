import { collectJsonStrings } from "@zoonk/utils/json";
import { type DrawnScreen } from "../drawn-screens";
import { getScreenTexts } from "./screen-texts";
import { findUnboundSourceCredit } from "./source-credit";

export function getScreenSourceCredit(screen: DrawnScreen): string | null {
  if (screen.kind === "activity") {
    return null;
  }

  const pictures = [
    "image" in screen ? screen.image : null,
    screen.kind === "check" ? screen.options.map(({ picture }) => picture) : [],
  ];

  return findUnboundSourceCredit({
    texts: [...getScreenTexts(screen).map(({ text }) => text), ...collectJsonStrings(pictures)],
    visual: "visual" in screen ? screen.visual : null,
  });
}
