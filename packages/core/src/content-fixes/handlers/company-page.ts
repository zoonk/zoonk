import { eq, foundRow, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { ownsLookFonts, toCompanyLook } from "../../brands/look/get-company-look";
import { companyLookSchema } from "../../brands/look/look-contract";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { changesField, sharedRowHandler } from "./shared-row";

const line = z.string().trim().min(1).max(PAGE_LIMITS.line);

const pageFields = {
  line: line
    .nullable()
    .meta({
      description:
        "Under the page's name: what the company offers and what people do with it. null for none",
    }),
};

export const brandPageSet = sharedRowHandler({
  audience: "everyone",
  fields: pageFields,
  load: async (db, id) => {
    const page = await db.query.brandPages.findFirst({ where: { id } });

    return page && { row: { line: page.line }, unit: { id, kind: "brandPage" } };
  },
  model: "BrandPage",
  rules:
    "One language's line on the company's page, under its name. What it says of each product is ProductWord.",
  table: "brand_pages",
  write: (tx, id, values, { now }) =>
    tx
      .update(tables.brandPages)
      .set({ ...z.object(pageFields).partial().parse(values), editedAt: now })
      .where(eq(tables.brandPages.id, id))
      .returning()
      .then(foundRow),
});

const siteFields = {
  color: z
    .string()
    .regex(/^#[\da-f]{6}$/u)
    .nullable()
    .meta({ description: "#rrggbb, lowercase" }),
  languages: z
    .array(z.enum(SUPPORTED_LOCALES))
    .min(1)
    .refine((languages) => new Set(languages).size === languages.length, {
      error: "Each language appears once",
    })
    .meta({ description: "The first is the main one" }),
  look: companyLookSchema
    .nullable()
    .meta({ description: "What the page wears, all of it at once. null for our own design" }),
};

/** A page as a design system's own tokens would make it. */
const LOOK_EXAMPLE = {
  look: {
    colors: { button: "#1f6b57", page: "#fbf7ef", text: "#24312d" },
    corner: 8,
    dark: { button: "#7fd1b9", page: "#101715", text: "#eef3f1" },
    text: { fontId: null, kind: "sans" },
    title: { fontId: null, kind: "serif", tracking: -10, weight: 500 },
  },
};

export const brandSiteSet = sharedRowHandler({
  audience: "company",
  example: LOOK_EXAMPLE,
  fields: siteFields,
  load: async (db, id) => {
    const site = await db.query.brandSites.findFirst({ where: { id } });

    return (
      site && {
        row: { color: site.color, languages: site.languages, look: toCompanyLook(site.look) },
        unit: { id: site.organizationId, kind: "organization" },
      }
    );
  },
  model: "BrandSite",
  rules:
    "color is behind the company's initials. languages are the page's. look is what the page wears, sent whole: start from get_company's. From a design system: page is background (canvas, surface), text is foreground (text, ink), button is primary (accent, brand), and never the color of the words on it. dark is the same three from its dark theme, or null without one. corner is a button's radius in px (1rem is 16), or pill from 9999px or 50%. title is its heading face, with its weight and its letter spacing in thousandths of an em (-0.02em is -20). text is its body face. fontId is one of get_company's fonts, and attach_font keeps one it lacks: null shows the device's own of that kind. Every color is #rrggbb, lowercase: turn hsl or oklch into it. Words people couldn't read are drawn darker or lighter by themselves.",
  table: "brand_sites",
  validate: async (row, next, { db, id }) => {
    const look = changesField({ next, row }, "look") ? toCompanyLook(next.look) : null;

    if (look && !(await ownsLookFonts({ look, siteId: id }, db))) {
      return "That typeface isn't this company's. Take one of get_company's, or attach it with attach_font.";
    }

    if (!changesField({ next, row }, "languages")) {
      return null;
    }

    const languages = siteFields.languages.parse(next.languages);
    const [main] = z.array(z.string()).parse(row.languages);

    if (main !== undefined && languages[0] !== main) {
      return `languages keeps ${main} first: the page was made in it.`;
    }

    const written = await db.query.brandPages.findMany({
      columns: { language: true },
      where: { language: { in: [...languages] }, organization: { brandSite: { id } } },
    });

    const missing = languages.find((code) => !written.some((page) => page.language === code));

    return missing
      ? `The page isn't written in ${missing} yet. Ask for it with prepare_page_language, or add it in the dashboard.`
      : null;
  },
  write: (tx, id, values) =>
    tx
      .update(tables.brandSites)
      .set(z.object(siteFields).partial().parse(values))
      .where(eq(tables.brandSites.id, id))
      .returning()
      .then(foundRow),
});
