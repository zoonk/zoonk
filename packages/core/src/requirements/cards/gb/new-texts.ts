import { type LawWithoutCourse } from "../../requirement-contract";

type OfficialText = LawWithoutCourse["texts"][number];

const READ_ON = "2026-12-26";
const LAWS = "https://www.legislation.gov.uk";
const NORTHERN_IRELAND = "https://www.hseni.gov.uk";

function text(id: string, name: string, title: string, url: string): OfficialText {
  return { id, name, readOn: READ_ON, title, url };
}

export const UK_FOOD = text(
  "uk-food-regulation",
  "Food hygiene Regulation 852/2004",
  "Regulation (EC) No 852/2004 on the hygiene of foodstuffs, as kept in UK law, annex II",
  `${LAWS}/eur/2004/852/annex/II`,
);

export const COSHH = text(
  "coshh-2002",
  "COSHH Regulations 2002",
  "Control of Substances Hazardous to Health Regulations 2002, regulation 12",
  `${LAWS}/uksi/2002/2677/regulation/12`,
);

export const COSHH_NORTHERN_IRELAND = text(
  "coshh-northern-ireland",
  "COSHH Regulations (Northern Ireland) 2003",
  "Control of Substances Hazardous to Health Regulations (Northern Ireland) 2003, regulation 12",
  `${LAWS}/nisr/2003/34/regulation/12`,
);

export const WORK_EQUIPMENT = text(
  "work-equipment-1998",
  "Work Equipment Regulations 1998",
  "Provision and Use of Work Equipment Regulations 1998, regulation 9",
  `${LAWS}/uksi/1998/2306/regulation/9`,
);

export const WORK_EQUIPMENT_NORTHERN_IRELAND = text(
  "hseni-work-equipment",
  "HSENI on work equipment",
  "HSENI, Provision and Use of Work Equipment Regulations (Northern Ireland) 1999",
  `${NORTHERN_IRELAND}/articles/provision-and-use-work-equipment-regulations-northern-ireland-1999-puwer`,
);

export const HEIGHTS = text(
  "work-at-height-2005",
  "Work at Height Regulations 2005",
  "Work at Height Regulations 2005, regulation 5",
  `${LAWS}/uksi/2005/735/regulation/5`,
);

export const HEIGHTS_NORTHERN_IRELAND = text(
  "work-at-height-northern-ireland",
  "Work at Height Regulations (Northern Ireland) 2005",
  "Work at Height Regulations (Northern Ireland) 2005, regulation 5",
  `${LAWS}/nisr/2005/279/regulation/5`,
);

export const PROTECTIVE_EQUIPMENT = text(
  "protective-equipment-1992",
  "Personal Protective Equipment at Work Regulations 1992",
  "Personal Protective Equipment at Work Regulations 1992, regulation 9",
  `${LAWS}/uksi/1992/2966/regulation/9`,
);

export const PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND = text(
  "hseni-protective-equipment",
  "HSENI on protective equipment",
  "HSENI, Personal protective equipment (PPE)",
  `${NORTHERN_IRELAND}/articles/personal-protective-equipment-ppe`,
);

export const ASBESTOS = text(
  "asbestos-2012",
  "Control of Asbestos Regulations 2012",
  "Control of Asbestos Regulations 2012, regulation 10",
  `${LAWS}/uksi/2012/632/regulation/10`,
);

export const ASBESTOS_NORTHERN_IRELAND = text(
  "hseni-asbestos",
  "HSENI on asbestos",
  "HSENI, Asbestos",
  `${NORTHERN_IRELAND}/topic/asbestos`,
);

export const SCOTLAND_ALCOHOL_ACT = text(
  "licensing-scotland-2005",
  "Licensing (Scotland) Act 2005",
  "Licensing (Scotland) Act 2005, schedule 3",
  `${LAWS}/asp/2005/16/schedule/3`,
);

export const SCOTLAND_ALCOHOL_TRAINING = text(
  "licensing-training-scotland-2007",
  "Licensing (Training of Staff) (Scotland) Regulations 2007",
  "Licensing (Training of Staff) (Scotland) Regulations 2007",
  `${LAWS}/ssi/2007/397/made`,
);

export const HEALTH_AND_CARE_ACT = text(
  "health-and-care-act-2022",
  "Health and Care Act 2022",
  "Health and Care Act 2022, section 181, Mandatory training on learning disability and autism",
  `${LAWS}/ukpga/2022/31/section/181`,
);

export const MONEY_LAUNDERING = text(
  "money-laundering-2017",
  "Money Laundering Regulations 2017",
  "Money Laundering, Terrorist Financing and Transfer of Funds Regulations 2017, regulation 24",
  `${LAWS}/uksi/2017/692/regulation/24`,
);

export const SCREENS_NORTHERN_IRELAND = text(
  "hseni-screens",
  "HSENI on working with screens",
  "HSENI, Display screen equipment",
  `${NORTHERN_IRELAND}/topic/display-screen-equipment`,
);

export const FIRST_AID_NORTHERN_IRELAND = text(
  "hseni-first-aid",
  "HSENI on first aid",
  "HSENI, First aid at work",
  `${NORTHERN_IRELAND}/articles/first-aid`,
);
