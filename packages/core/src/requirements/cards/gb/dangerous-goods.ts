import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { GREAT_BRITAIN, NORTHERN_IRELAND, UNITED_KINGDOM } from "./places";
import { DANGEROUS_GOODS, DANGEROUS_GOODS_LEFT_OUT } from "./texts/dangerous-work";

const RULE = [{ article: "Moving dangerous goods", text: DANGEROUS_GOODS.id }];

/** The rules on training are in the international agreements for road, sea and air, which we haven't read. */
export const gbDangerousGoods: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: RULE,
      id: "course",
      who: { en: "Somebody who knows the rules for how you send them" },
      words: {
        en: "Packing, labelling and sending dangerous goods, as far as each person’s job needs",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [NOT_READ],
      from: RULE,
      holds: [NOT_READ],
      id: "senders",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: { en: "Whoever packs, sends or drives them" },
    },
  ],
  id: "gb-dangerous-goods",
  languages: ["en"],
  name: { en: "Sending dangerous goods" },
  online: [NOT_READ],
  places: UNITED_KINGDOM,
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "dangerousGoods",
  texts: [DANGEROUS_GOODS, DANGEROUS_GOODS_LEFT_OUT],
  who: {
    alsoIn: [
      {
        places: [NORTHERN_IRELAND],
        words: { en: "We haven’t read whom Northern Ireland’s rules leave out." },
      },
    ],
    from: [...RULE, { article: "ADR exemptions", text: DANGEROUS_GOODS_LEFT_OUT.id }],
    leavesOut: [
      {
        for: { places: GREAT_BRITAIN },
        from: [{ article: "ADR exemptions", text: DANGEROUS_GOODS_LEFT_OUT.id }],
        words: { en: "A driver taking some along to use on a job" },
      },
    ],
    words: {
      en: "Companies that send or carry dangerous goods, such as loose batteries, paint or gas. The rules differ by road, by sea and by air, and we haven’t read them. Your carrier can say which hold.",
    },
  },
  work: ["dangerousGoods"],
});
