import { type BrandProfile } from "@zoonk/core/brands/directory/contract";
import { BrandMark } from "@zoonk/learner-web/brands/brand-mark";
import { Scene, placeStyle } from "@zoonk/ui/components/poster";
import { ArrowUpIcon, ChevronRightIcon, MenuIcon, PaperclipIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const SHOWN_PROBLEMS = 5;

/** The company's own page as a card, drawn from its words, with its mark leaning on it. Decoration: the page beside it says the same. */
export async function CompanyScene({ brand, question }: { brand: BrandProfile; question: string }) {
  const t = await getExtracted("publicGoal");
  const rows = brand.problems.slice(0, SHOWN_PROBLEMS);

  return (
    <Scene height={820} phone={430}>
      <div
        aria-hidden="true"
        className="st-piece st-company"
        style={placeStyle({ at: [160, 60, 372, 4], phone: [70, 0, 250, 4] })}
      >
        <div className="st-company-top">
          <BrandMark brand={brand} className="st-company-mark" />
          <b>{brand.name}</b>
          <MenuIcon />
        </div>
        <p className="st-company-question">{question}</p>
        <div className="st-company-box">
          <p>
            <b>{t("I want to")}</b> {brand.example}
          </p>
          <span>
            <PaperclipIcon />
            <i>
              <ArrowUpIcon />
            </i>
          </span>
        </div>
        <ul>
          {rows.map((problem) => (
            <li key={problem.id}>
              {problem.title}
              <ChevronRightIcon />
            </li>
          ))}
        </ul>
      </div>
      <div
        aria-hidden="true"
        className="st-figure st-company-tile"
        style={placeStyle({ at: [20, 520, 172, -8], layer: 3, phone: [16, 250, 104, -8] })}
      >
        <BrandMark brand={brand} className="size-full" />
      </div>
    </Scene>
  );
}
