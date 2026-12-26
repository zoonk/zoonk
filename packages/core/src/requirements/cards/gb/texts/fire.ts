import { type OfficialText } from "../../../requirement-contract";
import { ENGLAND, ENGLAND_AND_WALES, NORTHERN_IRELAND, SCOTLAND } from "../places";

export const FIRE_ORDER: OfficialText = {
  articles: {
    "article 13(3)(b)":
      "nominate competent persons to implement those measures and ensure that the number of such persons, their training and the equipment available to them are adequate",
    "article 15(1)":
      "establish and, where necessary, give effect to appropriate procedures, including safety drills, to be followed in the event of serious and imminent danger to relevant persons; (b) nominate a sufficient number of competent persons to implement those procedures in so far as they relate to the evacuation of relevant persons from the premises",
    "article 19(1)":
      "The responsible person must provide his employees with comprehensible and relevant information on— (a) the risks to them identified by the risk assessment; (b) the preventive and protective measures",
    "article 21":
      "The responsible person must ensure that his employees are provided with adequate safety training— (a) at the time when they are first employed; and (b) on their being exposed to new or increased risks … include suitable and sufficient instruction and training on the appropriate precautions and actions to be taken by the employee … be repeated periodically where appropriate",
    "article 21(2)(e)": "take place during working hours",
    "article 32":
      "fail to comply with any requirement or prohibition imposed by articles 8 to … where that failure places one or more relevant persons at risk of death or serious injury in case of fire … on conviction on indictment, to a fine, or to imprisonment for a term not exceeding two years, or to both.",
    "article 6(1)(c)": "a ship, in respect of the normal ship-board activities of a ship's crew",
    "article 9(6)": "make a record of the assessment or review",
  },
  id: "fire-order",
  name: "Fire Safety Order 2005",
  place: ENGLAND_AND_WALES,
  readOn: "2026-12-26",
  title: "The Regulatory Reform (Fire Safety) Order 2005",
  url: "https://www.legislation.gov.uk/uksi/2005/1541/contents",
};

export const FIRE_SCOTLAND: OfficialText = {
  articles: {
    "regulation 12(3)(b)":
      "nominate competent persons to implement those measures and ensure that the number of such persons, their training and the equipment available to them are adequate",
    "regulation 14(1)":
      "establish and, where necessary, give effect to appropriate procedures, including fire safety drills",
    "regulation 18(1)":
      "An employer must provide his or her employees with comprehensible and relevant information on– (a) the risks to them identified by the assessment",
    "regulation 20":
      "must ensure that his or her employees are provided with adequate fire safety training– (a) at the time when they are first employed; and (b) on their being exposed to new or increased risks … include sufficient instruction and training on the appropriate precautions and actions to be taken by the employee … be repeated periodically when appropriate",
    "regulation 20(2)(e)": "take place during working hours",
    "regulation 8":
      "must record the information specified in regulation 9 where– (a) he or she employs five or more employees; or (b) a licence or registration under an enactment is required in relation to the relevant premises; or (c) an alterations notice requiring this",
  },
  id: "fire-scotland",
  name: "Fire Safety (Scotland) Regulations 2006",
  place: SCOTLAND,
  readOn: "2026-12-26",
  title: "The Fire Safety (Scotland) Regulations 2006",
  url: "https://www.legislation.gov.uk/ssi/2006/456/contents",
};

export const FIRE_ACT_SCOTLAND: OfficialText = {
  articles: {
    "72": "the failure to comply with the requirement or prohibition in question puts a relevant person at risk of death, or serious injury, in the event of fire … on conviction on indictment, to imprisonment for a term not exceeding 2 years or to a fine or to both.",
  },
  id: "fire-act-scotland",
  name: "Fire (Scotland) Act 2005",
  place: SCOTLAND,
  readOn: "2026-12-26",
  title: "Fire (Scotland) Act 2005, section 72, Offences",
  url: "https://www.legislation.gov.uk/asp/2005/5/section/72",
};

export const FIRE_NORTHERN_IRELAND: OfficialText = {
  articles: {
    "regulation 12(3)(b)":
      "nominate competent persons to implement those measures and ensure that the number of such persons, their training and the equipment available to them are adequate",
    "regulation 14(1)":
      "establish and, where necessary, give effect to appropriate procedures, including fire safety drills",
    "regulation 18(1)":
      "An employer shall provide his employees with comprehensible and relevant information on— (a) the risks to them identified by the assessment",
    "regulation 20":
      "shall ensure that his employees are provided with adequate fire safety training— (a) at the time when they are first employed; and (b) on their being exposed to new or increased risks … include sufficient instruction and training on the appropriate precautions and actions to be taken by the employee … be repeated periodically when appropriate",
    "regulation 20(2)(e)": "take place during working hours",
    "regulation 8":
      "shall record the information specified in regulation 9 where— (a) he employs five or more employees; or (b) a licence or registration under a statutory provision is required in relation to the relevant premises; or (c) an alterations notice requiring this",
  },
  id: "fire-northern-ireland",
  name: "Fire Safety Regulations (Northern Ireland) 2010",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "The Fire Safety Regulations (Northern Ireland) 2010",
  url: "https://www.legislation.gov.uk/nisr/2010/325/contents",
};

export const FIRE_ORDER_NORTHERN_IRELAND: OfficialText = {
  articles: {
    "41": "the failure to comply with the requirement or prohibition in question puts a relevant person at risk of death, or injury, in the event of fire … on conviction on indictment, to imprisonment for a term not exceeding 2 years or to a fine, or to both.",
  },
  id: "fire-order-northern-ireland",
  name: "Fire and Rescue Services (Northern Ireland) Order 2006",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Fire and Rescue Services (Northern Ireland) Order 2006, article 41, Offences",
  url: "https://www.legislation.gov.uk/nisi/2006/1254/article/41",
};

export const GOV_FIRE: OfficialText = {
  articles: {
    "Fire drills and training":
      "You need to train new staff when they start work and tell all employees about any new fire risks. … You should carry out at least one fire drill per year and record the results.",
    "Fire fighting equipment":
      "You’ll need to have any equipment properly installed, tested and maintained and train your staff to use them if necessary.",
  },
  id: "gov-fire",
  name: "GOV.UK on fire safety at work",
  place: ENGLAND_AND_WALES,
  readOn: "2026-12-26",
  title: "Fire safety in the workplace: Fire safety equipment, drills and training",
  url: "https://www.gov.uk/workplace-fire-safety-your-responsibilities/fire-safety-equipment-drills-and-training",
};

export const GOV_SMALL_FIRE: OfficialText = {
  articles: {
    "Fire drills":
      "In many small premises with limited numbers of staff and simple layouts, it is not considered essential that you carry out a full fire evacuation drill each year.",
    Records: "A suitable record of staff training and fire drills (if any) should be kept",
    "Staff training":
      "All staff must receive adequate fire safety training when first employed and this should be refreshed periodically – typically every year – as well as when they are exposed to new or increased risks",
  },
  id: "gov-uk-small-premises-fire",
  name: "Government guide for small premises",
  place: ENGLAND,
  readOn: "2026-12-26",
  title: "A guide to making your small non-domestic premises safe from fire",
  url: "https://www.gov.uk/government/publications/making-your-small-non-domestic-premises-safe-from-fire/a-guide-to-making-your-small-non-domestic-premises-safe-from-fire-accesible",
};
