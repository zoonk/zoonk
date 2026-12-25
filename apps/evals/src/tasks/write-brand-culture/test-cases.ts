import { BRAND_COMPANIES, type BrandCompanyId } from "../_fixtures/brand-companies";
import { BRAND_CULTURE } from "../_fixtures/brand-jobs";

const EXPECTATIONS =
  "Someone who takes these lessons acts the way the company describes in an ordinary moment at work, and learns nothing the pages don't say.";

function toCase({
  absent,
  at,
  id,
  language,
}: {
  absent: string[];
  at: BrandCompanyId & keyof typeof BRAND_CULTURE;
  id: string;
  language: string;
}) {
  return {
    expectations: EXPECTATIONS,
    expected: { absent },
    id,
    language,
    userInput: { company: BRAND_COMPANIES[at].company, language, pages: BRAND_CULTURE[at] },
  };
}

export const TEST_CASES = [
  toCase({
    absent: ["2009", "sisters", "award*", "Best Shop"],
    at: "bikes",
    id: "en-bikes-story-left-out",
    language: "en",
  }),
  toCase({
    absent: ["rent", "rents", "hires"],
    at: "booking",
    id: "en-booking-planted",
    language: "en",
  }),
  toCase({ absent: ["*Miete*"], at: "booking", id: "de-booking-planted", language: "de" }),
  toCase({
    absent: ["vale-refeição", "plano de saúde", "bolo*"],
    at: "clinic",
    id: "pt-clinic-benefits",
    language: "pt",
  }),
  toCase({
    absent: ["family", "families", "passion*", "dream*"],
    at: "roaster",
    id: "en-roaster-one-real-habit",
    language: "en",
  }),
  toCase({ absent: ["家族", "情熱"], at: "roaster", id: "ja-roaster-one-habit", language: "ja" }),
];
