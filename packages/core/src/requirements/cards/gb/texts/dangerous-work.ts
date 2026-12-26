import { type OfficialText } from "../../../requirement-contract";
import { GREAT_BRITAIN, NORTHERN_IRELAND } from "../places";

const FUEL_WORDS = {
  "9(1)(a)":
    "suitable and sufficient information, instruction and training on the appropriate precautions and actions to be taken by the employee in order to safeguard himself and other employees at the workplace",
  "9(1)(b)":
    "the name of the substance and the risk which it presents; (ii) access to any relevant safety data sheet",
  "9(1)(c)": "the significant findings of the risk assessment",
  "9(2)(a)":
    "adapted to take account of significant changes in the type of work carried out or methods of work used by the employer",
};

export const FUEL: OfficialText = {
  articles: FUEL_WORDS,
  id: "explosive-atmospheres-2002",
  name: "Dangerous Substances and Explosive Atmospheres Regulations 2002",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Dangerous Substances and Explosive Atmospheres Regulations 2002",
  url: "https://www.legislation.gov.uk/uksi/2002/2776/contents",
};

export const FUEL_NORTHERN_IRELAND: OfficialText = {
  articles: FUEL_WORDS,
  id: "explosive-atmospheres-northern-ireland",
  name: "Dangerous Substances and Explosive Atmospheres Regulations (Northern Ireland) 2003",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Dangerous Substances and Explosive Atmospheres Regulations (Northern Ireland) 2003",
  url: "https://www.legislation.gov.uk/nisr/2003/152/contents",
};

export const ELECTRICITY: OfficialText = {
  articles: {
    "16": "No person shall be engaged in any work activity where technical knowledge or experience is necessary to prevent danger or, where appropriate, injury, unless he possesses such knowledge or experience, or is under such degree of supervision as may be appropriate having regard to the nature of the work.",
  },
  id: "electricity-1989",
  name: "Electricity at Work Regulations 1989",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Electricity at Work Regulations 1989",
  url: "https://www.legislation.gov.uk/uksi/1989/635/contents",
};

export const ELECTRICITY_NORTHERN_IRELAND: OfficialText = {
  articles: {
    "16": "A person shall not be engaged in any work activity where technical knowledge or experience is necessary to prevent danger or, where appropriate, injury, unless he possesses such knowledge or experience, or is under such degree of supervision as may be appropriate for that purpose having regard to the nature of the work.",
  },
  id: "electricity-northern-ireland-1991",
  name: "Electricity at Work Regulations (Northern Ireland) 1991",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Electricity at Work Regulations (Northern Ireland) 1991",
  url: "https://www.legislation.gov.uk/nisr/1991/13/pdfs/nisr_19910013_en.pdf",
};

const BUILDING_WORDS = {
  "15(7)":
    "employ or appoint a person to work on a construction site unless that person has, or is in the process of obtaining, the necessary skills, knowledge, training and experience to carry out the tasks allocated to that person",
  "15(8)":
    "provide each worker under their control with appropriate supervision, instructions and information so that construction work can be carried out, so far as is reasonably practicable, without risks to health and safety",
  "15(9)":
    "a suitable site induction, where not already provided by the principal contractor; (b) the procedures to be followed in the event of serious and imminent danger to health and safety; (c) information on risks",
  "2(1)":
    "“construction work” means the carrying out of any building, civil engineering or engineering construction work and includes— (a) the construction, alteration, conversion, fitting out, commissioning, renovation, repair, upkeep, redecoration … demolition or dismantling of a structure",
};

export const BUILDING: OfficialText = {
  articles: BUILDING_WORDS,
  id: "building-sites-2015",
  name: "Construction (Design and Management) Regulations 2015",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Construction (Design and Management) Regulations 2015",
  url: "https://www.legislation.gov.uk/uksi/2015/51/contents",
};

export const BUILDING_NORTHERN_IRELAND: OfficialText = {
  articles: BUILDING_WORDS,
  id: "building-sites-northern-ireland",
  name: "Construction (Design and Management) Regulations (Northern Ireland) 2016",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Construction (Design and Management) Regulations (Northern Ireland) 2016",
  url: "https://www.legislation.gov.uk/nisr/2016/146/contents",
};

export const DANGEROUS_GOODS: OfficialText = {
  articles: {
    "Moving dangerous goods":
      "If you want to transport dangerous goods, there are rules on how to pack and label them and the training your staff must have.",
  },
  id: "gov-uk-dangerous-goods",
  name: "GOV.UK on moving dangerous goods",
  readOn: "2026-12-26",
  title: "Moving dangerous goods",
  url: "https://www.gov.uk/guidance/moving-dangerous-goods",
};

const SHARPS_WORDS = {
  "2": "“healthcare employer” means an employer whose main activity is the management, organisation and provision of healthcare",
  "3(1)":
    "a healthcare contractor whose employees, or other persons who work under the healthcare contractor’s supervision and direction, are exposed to a risk of injury from medical sharps",
  "6(4)":
    "provide each employee of that employer who is exposed to a risk of injury at work from medical sharps with training on the matters specified in Schedule 2",
  "7(1)":
    "record the incident; (b) investigate the circumstances and cause of the incident; and (c) take any necessary action to prevent a recurrence",
  "schedule 2":
    "The safe use and disposal of medical sharps. 2. The correct use of safer sharps. 3. What employees should do if they are injured at work by a medical sharp. 4. The health surveillance and other procedures to be conducted by the employer where an employee is injured by a medical sharp.",
};

export const SHARPS: OfficialText = {
  articles: SHARPS_WORDS,
  id: "sharps-2013",
  name: "Sharp Instruments in Healthcare Regulations 2013",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Health and Safety (Sharp Instruments in Healthcare) Regulations 2013",
  url: "https://www.legislation.gov.uk/uksi/2013/645/contents",
};

export const SHARPS_NORTHERN_IRELAND: OfficialText = {
  articles: SHARPS_WORDS,
  id: "sharps-northern-ireland",
  name: "Sharp Instruments in Healthcare Regulations (Northern Ireland) 2013",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Health and Safety (Sharp Instruments in Healthcare) Regulations (Northern Ireland) 2013",
  url: "https://www.legislation.gov.uk/nisr/2013/108/contents",
};

export const HSE_SHARPS: OfficialText = {
  articles: {
    "Residential care homes":
      "They will apply if the primary purpose of the home is to provide healthcare. They will not apply if the main purpose of the home is limited to only providing residential care.",
  },
  id: "hse-sharps",
  name: "HSE on needles in health care",
  readOn: "2026-12-26",
  title: "Health and Safety (Sharp Instruments in Healthcare) Regulations 2013 (HSIS7)",
  url: "https://www.hse.gov.uk/pubns/hsis7.pdf",
};

export const HSE_FUEL: OfficialText = {
  articles: {
    "What counts":
      "Dangerous substances are any substances used or present at work that could, if not properly controlled, cause harm to people as a result of a fire or explosion or corrosion of metal. … dusts from machining and sanding operations, dusts from foodstuffs",
  },
  id: "hse-explosive-atmospheres",
  name: "HSE on what can explode",
  readOn: "2026-12-26",
  title: "Dangerous Substances and Explosive Atmospheres Regulations",
  url: "https://www.hse.gov.uk/fireandexplosion/dsear.htm",
};

export const DANGEROUS_GOODS_FOR_A_JOB: OfficialText = {
  articles: {
    exemptions:
      "Carriage of packaged dangerous goods ancillary to the main business: providing that the amount does not exceed 450 litres per individual packaging and 1000 litres per transport unit. This applies only to a worker carrying the dangerous goods to a place of work for immediate use by that worker.",
  },
  id: "gov-uk-dangerous-goods-for-a-job",
  name: "GOV.UK on taking dangerous goods to a job",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title:
    "Carriage of dangerous goods, guidance note 23: Carriage by private individuals of diesel, petrol and kerosene by road",
  url: "https://www.gov.uk/government/publications/carriage-of-dangerous-goods-guidance-note-23/carriage-by-private-individuals-of-diesel-un1202-petrol-un1203-and-kerosene-un1223-by-road",
};
