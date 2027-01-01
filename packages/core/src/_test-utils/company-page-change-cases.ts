import { type CompanyWorld } from "./company-world";

/** The same, for what the page groups its courses by and says of its products. */
export const COMPANY_PAGE_CHANGES: Record<string, (world: CompanyWorld) => object> = {
  "BrandPage setCourses": ({ academy, page }) => ({
    id: page.id,
    model: "BrandPage",
    setCourses: [academy.courses.last.id, academy.courses.lead.id],
  }),
  "BrandPage setProducts": ({ page, product, secondProduct }) => ({
    id: page.id,
    model: "BrandPage",
    setProducts: [secondProduct.id, product.id],
  }),
  "BrandPage setTopics": ({ academy, page }) => ({
    id: page.id,
    model: "BrandPage",
    setTopics: [academy.topics.second.id, academy.topics.first.id],
  }),
  "BrandTopic create": () => ({
    create: { names: { en: "Prices", pt: "Preços" } },
    model: "BrandTopic",
  }),
  "BrandTopic remove": ({ academy }) => ({
    id: academy.topics.first.id,
    model: "BrandTopic",
    remove: true,
  }),
  "BrandTopic set": ({ academy }) => ({
    id: academy.topics.first.id,
    model: "BrandTopic",
    set: { en: "Getting paid", pt: "Receber em dia" },
  }),
  "ProductWord set": ({ product }) => ({
    id: product.id,
    model: "ProductWord",
    set: { en: { line: "Chases late payers for you." }, pt: { line: "Cobra quem atrasa." } },
  }),
};
