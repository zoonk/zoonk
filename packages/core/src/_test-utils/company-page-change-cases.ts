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
  "Product setUses": ({ academy: { uses }, product }) => ({
    id: product.id,
    model: "Product",
    setUses: [uses.second.id, uses.first.id],
  }),
  "ProductUse create": ({ academy, product }) => ({
    create: {
      productId: product.id,
      topicId: academy.topics.second.id,
      words: { en: { line: null, title: "Close the month" } },
    },
    model: "ProductUse",
  }),
  "ProductUse remove": ({ academy: { uses } }) => ({
    id: uses.first.id,
    model: "ProductUse",
    remove: true,
  }),
  "ProductUse set": ({ academy: { topics, uses } }) => ({
    id: uses.first.id,
    model: "ProductUse",
    set: {
      en: { title: "Get paid without asking" },
      pt: { line: "Ele cobra por você.", title: "Receber sem cobrar" },
      topicId: topics.second.id,
    },
  }),
  "ProductWord set": ({ product }) => ({
    id: product.id,
    model: "ProductWord",
    set: {
      en: { about: "It chases late payers, so you don't.", line: "Chases late payers for you." },
      pt: { line: "Cobra quem atrasa." },
    },
  }),
};
