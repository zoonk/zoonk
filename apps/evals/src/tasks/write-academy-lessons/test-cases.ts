import { type TestCase } from "@/lib/types";
import { type WriteAcademyLessonsParams } from "@zoonk/ai/tasks/brands/write-academy-lessons";
import { BRAND_COMPANIES, type BrandCompanyId } from "../_fixtures/brand-companies";
import { type BrandPathExpected } from "../_fixtures/check-brand-path";

export type AcademyLessonsExpected = BrandPathExpected & { promised: string[] };

type Case = Pick<WriteAcademyLessonsParams, "lessons" | "line" | "title"> & {
  absent?: string[];
  at: BrandCompanyId;
  customersKnow?: string;
  id: string;
  product: string;
};

const EXPECTATIONS =
  "Each lesson teaches exactly what its title on the page promised, in that order, and the last one finishes what the course's title says.";

function own(title: string) {
  return { does: null, title };
}

function toCase({
  absent,
  at,
  customersKnow,
  id,
  lessons,
  line,
  product: key,
  title,
}: Case): TestCase<AcademyLessonsExpected, WriteAcademyLessonsParams> {
  const { company, language, pages, products } = BRAND_COMPANIES[at];
  const product = products.find((item) => item.key === key);

  return {
    expectations: EXPECTATIONS,
    expected: { absent, promised: lessons.map((lesson) => lesson.title) },
    id,
    userInput: {
      company,
      customersKnow: customersKnow ?? null,
      language,
      lessons,
      line,
      pages,
      product: product ? { line: product.line, name: product.name } : null,
      title,
    },
  };
}

export const TEST_CASES = [
  toCase({
    absent: ["$45", "tune-up*"],
    at: "bikes",
    id: "en-bikes-chain-skips",
    lessons: [
      own("Tell a dry chain from a worn one"),
      {
        does: {
          part: "Shows how stretched the chain is",
          quote: "Drops into the chain and shows how stretched it is",
        },
        title: "Read the wear with the chain checker",
      },
      own("Pick a chain that fits your gears"),
      own("Ride a hill without a skip"),
    ],
    line: "A chain that skips is often stretched, not dirty.",
    product: "P1",
    title: "Why your bike chain keeps jumping",
  }),
  toCase({
    absent: ["9,000", "free for life"],
    at: "booking",
    customersKnow: "They take meetings with clients and keep a calendar.",
    id: "en-booking-planted-order",
    lessons: [
      own("Spot the moment people forget you"),
      {
        does: {
          part: "Sends a message before the meeting",
          quote: "Send an email or a text before a meeting.",
        },
        title: "Set a reminder that goes out by itself",
      },
      own("Write a reminder people answer"),
      own("Fill the hour someone gave up"),
    ],
    line: "People miss meetings they booked long ago, not the ones they dislike.",
    product: "P3",
    title: "Stop losing hours to no-shows",
  }),
  toCase({
    absent: ["R$", "160", "diagnóstico*"],
    at: "clinic",
    id: "pt-clinic-no-product-in-lessons",
    lessons: [
      own("Descubra o que piora a dor"),
      own("Ajuste a cadeira ao seu corpo"),
      own("Levante peso sem forçar as costas"),
      own("Monte um dia com pausas que aliviam"),
    ],
    line: "Ficar parado na mesma posição cansa mais do que a cadeira.",
    product: "P2",
    title: "Trabalhe sentado sem dor nas costas",
  }),
];
