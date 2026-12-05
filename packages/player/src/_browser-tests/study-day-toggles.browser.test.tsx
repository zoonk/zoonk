import { render } from "@testing-library/react";
import { SUPPORTED_LOCALES, getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import { beforeAll, describe, expect, it } from "vitest";
import { WeekdayToggles } from "../../../learn/src/onboarding/steps/study-week";

const WIDTHS = [272, 327, 342, 366, 368, 380];
const FONT = "Study Day Geist";
const cases = SUPPORTED_LOCALES.flatMap((locale) => WIDTHS.map((width) => ({ locale, width })));

const fontUrl = new URL(
  "../../../../apps/main/src/lib/certificates/fonts/shaping/Geist-Variable.ttf",
  import.meta.url,
);

function labelFits(button: HTMLButtonElement) {
  const range = document.createRange();
  range.selectNodeContents(button.querySelector("[data-slot=weekday-label]") ?? button);
  const fragments = [...range.getClientRects()];
  const box = button.getBoundingClientRect();

  return (
    fragments.length === 1 &&
    fragments.every(({ left, right }) => left >= box.left && right <= box.right)
  );
}

describe("Study day toggles", () => {
  beforeAll(async () => {
    const font = new FontFace(FONT, `url("${fontUrl.href}")`, { weight: "100 900" });
    document.fonts.add(await font.load());

    return () => {
      document.fonts.delete(font);
    };
  });

  it.each(cases)(
    "keeps the $locale week on one row of equal circles inside $width px",
    ({ locale, width }) => {
      const { container } = render(
        <NextIntlClientProvider locale={getFormattingLocale(locale)} timeZone="UTC">
          <div lang={locale} style={{ fontFamily: FONT, width }}>
            <WeekdayToggles days={[1, 2, 3, 4, 5]} onChange={() => {}} />
          </div>
        </NextIntlClientProvider>,
      );

      const buttons = [...container.querySelectorAll("button")];
      const frame = container.querySelector("div[lang]")?.getBoundingClientRect();
      const boxes = buttons.map((button) => button.getBoundingClientRect());
      const first = boxes[0];

      if (!frame || !first) {
        throw new Error("The study days are missing");
      }

      expect(buttons).toHaveLength(7);

      for (const box of boxes) {
        expect(box.top).toBeCloseTo(first.top, 1);
        expect(box.width).toBeCloseTo(first.width, 1);
        expect(box.height).toBeCloseTo(box.width, 1);
        expect(box.left).toBeGreaterThanOrEqual(frame.left);
        expect(box.right).toBeLessThanOrEqual(frame.right + 0.5);
      }

      const named = buttons.every((button) => (button.getAttribute("aria-label") ?? "").length > 1);

      expect(buttons.every((button) => labelFits(button))).toBe(true);
      expect(named).toBe(true);
    },
  );
});
