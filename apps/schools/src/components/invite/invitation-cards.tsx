import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type CardToPrint, PrintCards } from "@zoonk/print/print-cards";
import { type ComponentProps } from "react";

/** Prints `cards` in the reader's language, once there are any. */
export function CardsToPrint({
  cards,
  ...sheet
}: Omit<ComponentProps<typeof PrintCards>, "cards" | "language"> & {
  cards: CardToPrint[] | null;
}) {
  const locale = useAppLocale();
  return cards && <PrintCards cards={cards} language={locale} {...sheet} />;
}
