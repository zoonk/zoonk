import {
  BrandOpeningStatus,
  OpeningEmployment,
  OpeningPayPeriod,
  type OpeningSection,
  OpeningWorkMode,
} from "@zoonk/db/enums";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { alreadyKnowSchema } from "./company-products";
import { idSchema } from "./fix-handler";

const MAX_TITLE = 160;
const MAX_PLACE = 120;
const MAX_PAY = 200;
const MAX_LINE = 4000;
const MAX_LINES = 60;
const MAX_AMOUNT = 999_999_999_999;

export const applyUrl = webUrlSchema.meta({ description: "Where people apply" });
export const place = z.string().trim().min(1).max(MAX_PLACE);
export const title = z.string().trim().min(1).max(MAX_TITLE);
const amount = z.number().positive().max(MAX_AMOUNT);

export const applicantsKnow = alreadyKnowSchema.meta({
  description:
    "In English: what someone who applies already has and can do, which new lessons start from. null when the job asks nothing of them. Lessons already written stay as they are",
});

const toLines = (description: string) =>
  z.array(z.string().trim().min(1).max(MAX_LINE)).max(MAX_LINES).meta({ description });

export const sectionFields = {
  about: toLines("This job in short, a paragraph each. What the company is goes in `company`"),
  asks: toLines("What someone has to bring"),
  company: toLines("What the company says of itself, a paragraph each"),
  does: toLines("What they'll do"),
  offers: toLines("What the company gives, and how one works there"),
  plus: toLines("What helps and isn't required"),
  steps: toLines("How the company hires, in order"),
} satisfies Record<OpeningSection, z.ZodType>;

export const factFields = {
  closesOn: z.iso
    .date()
    .nullable()
    .meta({ description: "The last day to apply. The job closes once it's over" }),
  employment: z.enum(OpeningEmployment).nullable(),
  pay: z
    .string()
    .trim()
    .min(1)
    .max(MAX_PAY)
    .nullable()
    .meta({ description: "The pay in words, for one its amounts can't say" }),
  payCurrency: z
    .string()
    .regex(/^[A-Z]{3}$/u)
    .nullable()
    .meta({ description: "ISO 4217, such as EUR" }),
  payMax: amount.nullable(),
  payMin: amount.nullable().meta({ description: "The same as payMax for one amount" }),
  payPeriod: z.enum(OpeningPayPeriod).nullable(),
  postedOn: z.iso.date().nullable().meta({ description: "The day the company published it" }),
  workMode: z.enum(OpeningWorkMode).nullable(),
};

export const productIds = z
  .array(idSchema)
  .refine((ids) => new Set(ids).size === ids.length, { error: "Each product appears once" })
  .meta({ description: "The company's products it works on" });

export const rowFields = {
  ...factFields,
  applicantsKnow,
  applyUrl,
  place: place.nullable(),
  status: z
    .enum(BrandOpeningStatus)
    .meta({ description: "closed: it leaves every list, and plans people started stay" }),
  team: place.nullable(),
  title,
};
