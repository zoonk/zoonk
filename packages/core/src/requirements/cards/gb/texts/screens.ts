import { type OfficialText } from "../../../requirement-contract";
import { GREAT_BRITAIN, NORTHERN_IRELAND } from "../places";

export const SCREEN_REGULATIONS: OfficialText = {
  articles: {
    "regulation 1(2)(d) and 6":
      "“user” means an employee who habitually uses display screen equipment as a significant part of his normal work … the employer who carries on the undertaking shall ensure that he is provided with adequate health and safety training in the use of any workstation upon which he may be required to work.",
    "regulation 1(4)":
      "drivers’ cabs or control cabs for vehicles or machinery … portable systems not in prolonged use; (e) calculators, cash registers",
    "regulation 2":
      "Every employer shall perform a suitable and sufficient analysis of those workstations",
    "regulation 2 and 7(1)":
      "Every employer shall perform a suitable and sufficient analysis of those workstations … Every employer shall ensure that operators and users at work in his undertaking are provided with adequate information about– (a) all aspects of health and safety relating to their workstations",
    "regulation 4":
      "Every employer shall so plan the activities of users at work in his undertaking that their daily work on display screen equipment is periodically interrupted by such breaks or changes of activity as reduce their workload at that equipment.",
    "regulation 5 and 7(3)":
      "if requested by that person, ensure that an appropriate eye and eyesight test is carried out on him by a competent person … Every employer shall ensure that users employed by him are provided with adequate information about such measures taken by him in compliance with his duties under regulations 5 and 6(1)",
    "regulation 5(1) to (5)":
      "if requested by that person, ensure that an appropriate eye and eyesight test is carried out on him by a competent person … Every employer shall ensure that each user employed by him is provided with special corrective appliances appropriate for the work being done by the user concerned",
    "regulation 6(1)":
      "adequate health and safety training in the use of any workstation upon which he may be required to work",
    "regulation 6(1A)":
      "In the case of a person mentioned in sub-paragraph (b) of paragraph (1) the training shall be provided before he becomes a user.",
    "regulation 6(2)":
      "Every employer shall ensure that each user at work in his undertaking is provided with adequate health and safety training whenever the organisation of any workstation in that undertaking upon which he may be required to work is substantially modified.",
  },
  id: "screen-regulations-1992",
  name: "Display Screen Equipment Regulations 1992",
  readOn: "2026-12-26",
  title: "The Health and Safety (Display Screen Equipment) Regulations 1992",
  url: "https://www.legislation.gov.uk/uksi/1992/2792/contents",
};

export const HSE_SCREENS: OfficialText = {
  articles: {
    "Training and information":
      "It should include: … good posture … adjusting chairs and other furniture … adjusting screens and lighting to avoid reflections and glare … breaks and changes of activity … how to report problems … Employers should also tell users about the general arrangements they have made for health and safety in their DSE work, and how they can apply for an eye test.",
  },
  id: "hse-screens",
  name: "HSE on working with screens",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Working safely with display screen equipment: Training and information",
  url: "https://www.hse.gov.uk/msd/dse/training-information.htm",
};

export const HSE_SCREENS_OVERVIEW: OfficialText = {
  articles: {
    Overview:
      "The Health and Safety (Display Screen Equipment) Regulations apply to workers who use DSE daily, for continuous periods of an hour or more. … The regulations don't apply to workers who use DSE infrequently or only use it for a short time.",
  },
  id: "hse-screens-overview",
  name: "HSE on who works with screens",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Working safely with display screen equipment: Overview",
  url: "https://www.hse.gov.uk/msd/dse/index.htm",
};

/** Only a scan as it was made in 1992. What changed since is in the next one. */
export const SCREENS_NORTHERN_IRELAND: OfficialText = {
  articles: {
    "regulation 6":
      "Every employer shall so plan the activities of users at work in his undertaking that their daily work on display screen equipment is periodically interrupted by such breaks or changes of activity as reduce their workload at that equipment.",
    "regulation 8(2)":
      "Every employer shall ensure that each user at work in his undertaking is provided with adequate health and safety training whenever the organisation of any workstation therein upon which he may be required to work is substantially modified.",
    "regulation 9(1)":
      "Every employer shall ensure that operators and users at work in his undertaking are provided with adequate information about- (a) all aspects of health and safety relating to their workstations",
  },
  id: "screens-northern-ireland-1992",
  name: "Display Screen Equipment Regulations (Northern Ireland) 1992",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Health and Safety (Display Screen Equipment) Regulations (Northern Ireland) 1992",
  url: "https://www.legislation.gov.uk/nisr/1992/513/pdfs/nisr_19920513_en.pdf",
};

export const SCREENS_NORTHERN_IRELAND_CHANGE: OfficialText = {
  articles: {
    "regulation 3(d)":
      "shall ensure that he is provided with adequate health and safety training in the use of any workstation upon which he may be required to work. (1A) In the case of a person mentioned in sub-paragraph (b) of paragraph (1) the training shall be provided before he becomes a user.",
  },
  id: "screens-northern-ireland-2003",
  name: "What changed in 2003",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Health and Safety (Miscellaneous Amendments) Regulations (Northern Ireland) 2003",
  url: "https://www.legislation.gov.uk/nisr/2003/423/contents/made",
};

export const HSENI_SCREENS: OfficialText = {
  articles: {
    "DSE training":
      "The areas covered by such training should include: … instruction on using a workstation appropriately, including advice on how to achieve good posture … explanation of ULDs, the associated risk factors, the potential symptoms and the systems in place to report suspected ULDs … detail of eye and eyesight tests available to workers … detail of how daily work will be planned to allow for periodic interruptions by breaks or changes in work activity",
    "What must I do as an employer?":
      "The Regulations apply to workers who use DSE daily (for an hour or more at a time). … The Regulations can also apply to workers who work at home on a permanent or long-term basis",
    "analyse workstations": "analyse DSE user workstations to assess and reduce risks",
    "eye tests":
      "provide DSE users with eye and eyesight tests on request, and appropriate safety spectacles where necessary … Should a worker require glasses for DSE use only, these must be provided by the employer.",
  },
  id: "hseni-screens",
  name: "HSENI on working with screens",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "HSENI, Display screen equipment",
  url: "https://www.hseni.gov.uk/topic/display-screen-equipment",
};
