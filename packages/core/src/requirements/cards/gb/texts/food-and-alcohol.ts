import { type OfficialText } from "../../../requirement-contract";
import {
  ENGLAND,
  ENGLAND_AND_WALES,
  GREAT_BRITAIN,
  NORTHERN_IRELAND,
  SCOTLAND,
  WALES,
} from "../places";

const HYGIENE_WORDS = {
  "chapter XII, point 1":
    "that food handlers are supervised and instructed and/or trained in food hygiene matters commensurate with their work activity",
  "chapter XII, point 2":
    "that those responsible for the development and maintenance of the procedure referred to in Article 5(1) of this Regulation or for the operation of relevant guides have received adequate training in the application of the HACCP principles",
};

export const UK_FOOD: OfficialText = {
  articles: HYGIENE_WORDS,
  id: "uk-food-regulation",
  name: "Food hygiene Regulation 852/2004",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Regulation (EC) No 852/2004 on the hygiene of foodstuffs, as kept in UK law, annex II",
  url: "https://www.legislation.gov.uk/eur/2004/852/annex/II",
};

/** Northern Ireland still follows the European Union's own. */
export const EU_FOOD: OfficialText = {
  articles: HYGIENE_WORDS,
  id: "eu-food-regulation",
  name: "Food hygiene Regulation 852/2004, as it holds in Northern Ireland",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Regulation (EC) No 852/2004 on the hygiene of foodstuffs, annex II",
  url: "https://eur-lex.europa.eu/eli/reg/2004/852/2021-03-24",
};

export const GOV_FOOD_STAFF: OfficialText = {
  articles: {
    "Staff training":
      "You must be able to show that your staff have the right skills and up-to-date training for their role. Keep a record of any training staff have completed so you can show this during an inspection. … training on the job … self-study … relevant previous experience Food handlers do not have to hold a food hygiene certificate. … Staff must be trained to manage allergies .",
  },
  id: "gov-uk-food-staff",
  name: "GOV.UK on training food staff",
  readOn: "2026-12-26",
  title: "Running a food business: Staff training, illness and hygiene",
  url: "https://www.gov.uk/running-food-business/staff-training-illness-hygiene",
};

const FOOD_PENALTY =
  "on conviction on indictment to imprisonment for a term not exceeding two years, to a fine or to both.";

export const FOOD_ENGLAND: OfficialText = {
  articles: { "19(2)": FOOD_PENALTY },
  id: "food-safety-england-2013",
  name: "Food Safety and Hygiene (England) Regulations 2013",
  place: ENGLAND,
  readOn: "2026-12-26",
  title: "Food Safety and Hygiene (England) Regulations 2013, regulation 19",
  url: "https://www.legislation.gov.uk/uksi/2013/2996/regulation/19",
};

export const FOOD_WALES: OfficialText = {
  articles: { "17(2)": FOOD_PENALTY },
  id: "food-hygiene-wales-2006",
  name: "Food Hygiene (Wales) Regulations 2006",
  place: WALES,
  readOn: "2026-12-26",
  title: "Food Hygiene (Wales) Regulations 2006, regulation 17",
  url: "https://www.legislation.gov.uk/wsi/2006/31/regulation/17",
};

export const FOOD_SCOTLAND: OfficialText = {
  articles: { "17(2)": FOOD_PENALTY },
  id: "food-hygiene-scotland-2006",
  name: "Food Hygiene (Scotland) Regulations 2006",
  place: SCOTLAND,
  readOn: "2026-12-26",
  title: "Food Hygiene (Scotland) Regulations 2006, regulation 17",
  url: "https://www.legislation.gov.uk/ssi/2006/3/regulation/17",
};

export const FOOD_NORTHERN_IRELAND: OfficialText = {
  articles: { "17(2)": FOOD_PENALTY },
  id: "food-hygiene-northern-ireland-2006",
  name: "Food Hygiene Regulations (Northern Ireland) 2006",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Food Hygiene Regulations (Northern Ireland) 2006, regulation 17",
  url: "https://www.legislation.gov.uk/nisr/2006/3/regulation/17",
};

export const SCOTLAND_ALCOHOL_ACT: OfficialText = {
  articles: {
    "paragraph 6(1)":
      "No person (other than a person who holds a personal licence) is to work in the premises in the capacity mentioned in sub-paragraph (2) unless that person has complied with such requirements as to the training of staff as may be prescribed",
    "paragraph 6(2)":
      "a capacity (whether paid or unpaid) which involves the person— (a) making sales of alcohol, or (b) where alcohol is sold on the premises for consumption on the premises, serving such alcohol to any person.",
    "paragraph 6(2A)":
      "there must be kept on the premises a training record which relates to that person and is in the form set out in the Schedule to the Licensing (Mandatory Conditions No. 2) (Scotland) Regulations 2007.",
  },
  id: "licensing-scotland-2005",
  name: "Licensing (Scotland) Act 2005",
  readOn: "2026-12-26",
  title: "Licensing (Scotland) Act 2005, schedule 3",
  url: "https://www.legislation.gov.uk/asp/2005/16/schedule/3",
};

export const SCOTLAND_ALCOHOL_OFFENCE: OfficialText = {
  articles: {
    "1": "Alcohol is not to be sold on any premises except under and in accordance with— (a) a premises licence … a fine not exceeding £20,000, (b) imprisonment for a term not exceeding 6 months, or (c) both.",
  },
  id: "licensing-scotland-2005-offence",
  name: "Licensing (Scotland) Act 2005, the penalty",
  readOn: "2026-12-26",
  title: "Licensing (Scotland) Act 2005, section 1",
  url: "https://www.legislation.gov.uk/asp/2005/16/section/1",
};

export const SCOTLAND_ALCOHOL_TRAINING: OfficialText = {
  articles: {
    "2": "must have received relevant training from a person who at the time of providing the training holds– (a) a personal licence; or (b) a qualification accredited for the purposes of this regulation by the Scottish Qualifications Authority.",
    "3": "“relevant training” means training of at least 2 hours' duration which covers each of the matters specified in the Schedule.",
    schedule:
      "Offences under the Act, particularly those involving persons under the age of 18. 11. Proof of age … Best practice as regards standards of service and refusing service. 14. Units of alcohol … Good practice in managing conflict situations.",
  },
  id: "licensing-training-scotland-2007",
  name: "Licensing (Training of Staff) (Scotland) Regulations 2007",
  readOn: "2026-12-26",
  title: "Licensing (Training of Staff) (Scotland) Regulations 2007",
  url: "https://www.legislation.gov.uk/ssi/2007/397/made",
};

export const SCOTLAND_LICENCE_HOLDERS: OfficialText = {
  articles: {
    "87(1)":
      "The holder of a personal licence must, no later than 3 months after the expiry of— (a) the period of 5 years beginning with the date on which the licence holder's licence was issued, and (b) each subsequent period of 5 years during which the licence has effect, produce to the Licensing Board which issued the licence evidence in the prescribed form of the licence holder's having complied, during that period, with such requirements as to the training",
    "87(3)":
      "If a personal licence holder fails to comply with subsection (1), the Licensing Board which issued the licence held by the licence holder must revoke the licence.",
  },
  id: "licensing-scotland-2005-licence-holders",
  name: "Licensing (Scotland) Act 2005, licence holders",
  readOn: "2026-12-26",
  title: "Licensing (Scotland) Act 2005, section 87, Licence holder’s duty to undertake training",
  url: "https://www.legislation.gov.uk/asp/2005/16/section/87",
};

export const LICENSING_ACT: OfficialText = {
  articles: {
    "19(2)":
      "no supply of alcohol may be made under the premises licence— (a) at a time when there is no designated premises supervisor in respect of the premises licence, or (b) at a time when the designated premises supervisor does not hold a personal licence or his personal licence is suspended.",
    "19(3)":
      "every supply of alcohol under the premises licence must be made or authorised by a person who holds a personal licence.",
  },
  id: "licensing-act-2003",
  name: "Licensing Act 2003",
  readOn: "2026-12-26",
  title:
    "Licensing Act 2003, section 19, Mandatory conditions where licence authorises supply of alcohol",
  url: "https://www.legislation.gov.uk/ukpga/2003/17/section/19",
};

export const LICENSING_ACT_QUALIFICATION: OfficialText = {
  articles: {
    "120(2)": "he possesses a licensing qualification or is a person of a prescribed description",
    "120(8)":
      "a qualification obtained in Scotland or Northern Ireland or in an EEA State … which is equivalent",
  },
  id: "licensing-act-2003-qualification",
  name: "Licensing Act 2003, personal licences",
  readOn: "2026-12-26",
  title: "Licensing Act 2003, section 120, Determination of application for grant",
  url: "https://www.legislation.gov.uk/ukpga/2003/17/section/120",
};

export const GOV_ALCOHOL: OfficialText = {
  articles: {
    "Designated premises supervisors":
      "All businesses and organisations selling or supplying alcohol, except members clubs and certain community premises must have a designated premises supervisor.",
  },
  id: "gov-uk-alcohol",
  name: "GOV.UK on licences to sell alcohol",
  place: ENGLAND_AND_WALES,
  readOn: "2026-12-26",
  title: "Alcohol licensing",
  url: "https://www.gov.uk/guidance/alcohol-licensing",
};

export const UK_FOOD_FARMS: OfficialText = {
  articles: {
    "annex I, part A":
      "the transport, storage and handling of primary products at the place of production, provided that this does not substantially alter their nature … to ensure that staff handling foodstuffs are in good health and undergo training on health risks",
  },
  id: "uk-food-regulation-farms",
  name: "Food hygiene Regulation 852/2004, farms",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Regulation (EC) No 852/2004 on the hygiene of foodstuffs, as kept in UK law, annex I",
  url: "https://www.legislation.gov.uk/eur/2004/852/annex/I",
};
