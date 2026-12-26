import { type OfficialText } from "../../../requirement-contract";
import { GREAT_BRITAIN, NORTHERN_IRELAND } from "../places";

const COSHH_WORDS = {
  "12(1)":
    "Every employer who undertakes work which is liable to expose an employee to a substance hazardous to health shall provide that employee with suitable and sufficient information, instruction and training.",
  "12(2)":
    "the names of those substances and the risk which they present to health … access to any relevant safety data sheet … the significant findings of the risk assessment … the appropriate precautions and actions to be taken by the employee in order to safeguard himself and other employees at the workplace … the results of any monitoring of exposure",
  "12(3)(a)":
    "adapted to take account of significant changes in the type of work carried out or methods of work used by the employer",
};

export const COSHH: OfficialText = {
  articles: COSHH_WORDS,
  id: "coshh-2002",
  name: "COSHH Regulations 2002",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Control of Substances Hazardous to Health Regulations 2002",
  url: "https://www.legislation.gov.uk/uksi/2002/2677/contents",
};

export const COSHH_NORTHERN_IRELAND: OfficialText = {
  articles: COSHH_WORDS,
  id: "coshh-northern-ireland",
  name: "COSHH Regulations (Northern Ireland) 2003",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Control of Substances Hazardous to Health Regulations (Northern Ireland) 2003",
  url: "https://www.legislation.gov.uk/nisr/2003/34/contents",
};

export const HSE_CHEMICALS: OfficialText = {
  articles: {
    Records: "Keep basic training records.",
    Who: "Provide information, training and instruction for employees who work with substances hazardous to health. This includes cleaning and maintenance staff.",
  },
  id: "hse-chemicals",
  name: "HSE on training for work with chemicals",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Training for employees working with substances hazardous to health",
  url: "https://www.hse.gov.uk/coshh/basics/training.htm",
};

const ASBESTOS_WORDS = {
  "10(1)":
    "is given adequate information, instruction and training where that employee— (a) is or is liable to be exposed to asbestos, or if that employee supervises such employees, so that those employees are aware of— (i) the properties of asbestos and its effects on health, including its interaction with smoking",
  "10(2)(a)": "given at regular intervals",
  "10(2)(b)":
    "adapted to take account of significant changes in the type of work carried out or methods of work used by the employer",
  "10(2)(c)": "the significant findings of the risk assessment",
};

export const ASBESTOS: OfficialText = {
  articles: ASBESTOS_WORDS,
  id: "asbestos-2012",
  name: "Control of Asbestos Regulations 2012",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Control of Asbestos Regulations 2012",
  url: "https://www.legislation.gov.uk/uksi/2012/632/contents",
};

export const ASBESTOS_NORTHERN_IRELAND: OfficialText = {
  articles: ASBESTOS_WORDS,
  id: "asbestos-northern-ireland",
  name: "Control of Asbestos Regulations (Northern Ireland) 2012",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Control of Asbestos Regulations (Northern Ireland) 2012",
  url: "https://www.legislation.gov.uk/nisr/2012/179/contents",
};

/** Northern Ireland's regulator sends people to this page of Great Britain's. */
export const HSE_ASBESTOS_TRAINING: OfficialText = {
  articles: {
    "Asbestos awareness":
      "It will not prepare workers, or self-employed contractors, to carry out work with asbestos-containing materials. … including the increased risk of developing lung cancer for asbestos workers who smoke … the general procedures to deal with an emergency, eg an uncontrolled release of asbestos dust into the workplace … HSE recognises the use of e-learning as a viable delivery method, among others, for asbestos awareness training",
    "Certificates of training":
      "There is no legal requirement for employees to hold a certificate of training before they can work with asbestos.",
    "Licensable work":
      "Most work with higher risk asbestos-containing materials must be carried out by licensed contractors.",
    "Record keeping":
      "A record of the information, instruction and training received by each individual should be kept",
    "Refreshing asbestos awareness":
      "There is no legal requirement to repeat an entire formal awareness refresher training course every 12 months. However some form of refresher should be given, as necessary, to help ensure knowledge of asbestos awareness is maintained.",
    "Refreshing work with asbestos":
      "Refresher information, instruction and training for licensable and non-licensable work should be provided every year, or more frequently if: … work methods change",
    "Selecting a competent trainer":
      "Competent providers of information, instruction and training should have adequate practical experience in the asbestos sector",
  },
  id: "hse-asbestos-training",
  name: "HSE on asbestos training",
  readOn: "2026-12-26",
  title: "Asbestos information, instruction and training",
  url: "https://www.hse.gov.uk/asbestos/training.htm",
};

export const HSE_ASBESTOS: OfficialText = {
  articles: {
    "Buildings from before 2000":
      "People working in certain trades are more likely to come across asbestos, particularly if they work on buildings which date from before 2000.",
  },
  id: "hse-asbestos",
  name: "HSE on where asbestos is",
  readOn: "2026-12-26",
  title: "Introduction to asbestos safety",
  url: "https://www.hse.gov.uk/asbestos/introduction/index.htm",
};

const NOISE_WORDS = {
  "10(1)":
    "Where his employees are exposed to noise which is likely to be at or above a lower exposure action value, the employer shall provide those employees and their representatives with suitable and sufficient information, instruction and training.",
  "10(2)":
    "the nature of risks from exposure to noise … the organisational and technical measures taken … the significant findings of the risk assessment … the availability and provision of personal hearing protectors under regulation 7 and their correct use … why and how to detect and report signs of hearing damage … the entitlement to health surveillance under regulation 9 and its purposes … safe working practices to minimise exposure to noise",
  "10(3)":
    "updated to take account of significant changes in the type of work carried out or the working methods used by the employer",
  "2(1)": "recorded music is played in a restaurant, bar, public house, discotheque or nightclub",
  "4(1)":
    "a daily or weekly personal noise exposure of 80 dB (A-weighted); and (b) a peak sound pressure … 135 dB",
};

export const NOISE: OfficialText = {
  articles: NOISE_WORDS,
  id: "noise-2005",
  name: "Noise at Work Regulations 2005",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Control of Noise at Work Regulations 2005",
  url: "https://www.legislation.gov.uk/uksi/2005/1643/contents",
};

export const NOISE_NORTHERN_IRELAND: OfficialText = {
  articles: NOISE_WORDS,
  id: "noise-northern-ireland",
  name: "Noise at Work Regulations (Northern Ireland) 2006",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Control of Noise at Work Regulations (Northern Ireland) 2006",
  url: "https://www.legislation.gov.uk/nisr/2006/1/contents",
};

export const HSE_NOISE: OfficialText = {
  articles: {
    "80 decibels":
      "(daily or weekly average exposure) … the level at which employers must assess the risk to workers' health and provide them with information and training is 80 dB(A)",
  },
  id: "hse-noise",
  name: "HSE on the noise rules",
  readOn: "2026-12-26",
  title: "Noise: Regulations",
  url: "https://www.hse.gov.uk/noise/regulations.htm",
};

export const HSE_NOISE_GUIDE: OfficialText = {
  articles: {
    "Do I have a noise problem at work?":
      "your employees have to raise their voices to carry out a normal conversation when about 2 m apart for at least part of the day",
  },
  id: "hse-noise-guide",
  name: "HSE’s brief guide to noise",
  readOn: "2026-12-26",
  title: "Noise at work: A brief guide to controlling the risks (INDG362)",
  url: "https://www.hse.gov.uk/pubns/indg362.pdf",
};

const VIBRATION_WORDS = {
  "8(1)":
    "the risk assessment indicates that there is a risk to the health of his employees who are, or who are liable to be, exposed to vibration; or (b) employees are likely to be exposed to vibration at or above an exposure action value, the employer shall provide those employees and their representatives with suitable and sufficient information, instruction and training.",
  "8(2)":
    "the organisational and technical measures taken … the significant findings of the risk assessment … why and how to detect and report signs of injury; (e) entitlement to appropriate health surveillance under regulation 7 and its purposes; (f) safe working practices to minimise exposure to vibration",
  "8(3)":
    "updated to take account of significant changes in the type of work carried out or the working methods used by the employer",
};

export const VIBRATION: OfficialText = {
  articles: VIBRATION_WORDS,
  id: "vibration-2005",
  name: "Vibration at Work Regulations 2005",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Control of Vibration at Work Regulations 2005",
  url: "https://www.legislation.gov.uk/uksi/2005/1093/contents",
};

export const VIBRATION_NORTHERN_IRELAND: OfficialText = {
  articles: VIBRATION_WORDS,
  id: "vibration-northern-ireland",
  name: "Vibration at Work Regulations (Northern Ireland) 2005",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Control of Vibration at Work Regulations (Northern Ireland) 2005",
  url: "https://www.legislation.gov.uk/nisr/2005/397/contents",
};

export const HSE_VIBRATION: OfficialText = {
  articles: {
    "How long is too long":
      "is likely to result in exposure at or above the EAV after: … the use of a hammer action tool for about 15 minutes; or … the use of non-hammer action tools for about one hour.",
  },
  id: "hse-vibration",
  name: "HSE’s brief guide to vibration",
  readOn: "2026-12-26",
  title: "Hand-arm vibration at work: A brief guide (INDG175)",
  url: "https://www.hse.gov.uk/pubns/indg175.pdf",
};

export const BIOLOGICAL_AGENTS: OfficialText = {
  articles: { "2(1)": "“substance hazardous to health” means … which is a biological agent" },
  id: "coshh-2002-meanings",
  name: "COSHH Regulations 2002, what counts",
  readOn: "2026-12-26",
  title: "Control of Substances Hazardous to Health Regulations 2002, regulation 2",
  url: "https://www.legislation.gov.uk/uksi/2002/2677/regulation/2",
};
