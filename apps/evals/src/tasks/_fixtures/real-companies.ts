import fixtures from "./real-companies.json";

type RealCompany = {
  company: string;
  courses: { line: string; product: string; title: string }[];
  language: string;
  /** What its website said in December 2026, a few of its pages. */
  pages: string;
  products: { line: string; name: string }[];
};

/** Real companies of unrelated kinds, with courses `write-brand-academy` wrote for them. */
export const REAL_COMPANIES: Record<keyof typeof fixtures, RealCompany> = fixtures;
