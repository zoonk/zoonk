import { type LawWithoutCourse } from "../../requirement-contract";

type OfficialText = LawWithoutCourse["texts"][number];

const READ_ON = "2026-12-26";
const CFR = "https://www.ecfr.gov/current";
const CALIFORNIA = "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml";
const WASHINGTON = "https://app.leg.wa.gov";

function osha(section: string, title: string): OfficialText {
  return {
    id: `osha-${section.replace(".", "-")}`,
    name: `29 CFR ${section}`,
    readOn: READ_ON,
    title: `29 CFR ${section}, ${title}`,
    url: `${CFR}/title-29/section-${section}`,
  };
}

export const OSHA_CHEMICALS = osha("1910.1200", "Hazard communication");
export const OSHA_BLOOD = osha("1910.1030", "Bloodborne pathogens");
export const OSHA_EXTINGUISHERS = osha("1910.157", "Portable fire extinguishers");
export const OSHA_EMERGENCY = osha("1910.38", "Emergency action plans");
export const OSHA_EQUIPMENT = osha("1910.132", "Personal protective equipment");
export const OSHA_RESPIRATORS = osha("1910.134", "Respiratory protection");
export const OSHA_NOISE = osha("1910.95", "Occupational noise exposure");
export const OSHA_LOCKOUT = osha("1910.147", "The control of hazardous energy (lockout/tagout)");
export const OSHA_FALLS = osha("1910.30", "Training requirements for fall hazards");
export const OSHA_SITE_FALLS = osha("1926.503", "Fall protection training in construction");
export const OSHA_SITE = osha("1926.21", "Safety training and education in construction");
export const OSHA_SCAFFOLDS = osha("1926.454", "Scaffold training");
export const OSHA_LADDERS = osha("1926.1060", "Ladder and stairway training");
export const OSHA_FIRST_AID = osha("1910.151", "Medical services and first aid");

export const DOT_HAZMAT: OfficialText = {
  id: "cfr-49-172-704",
  name: "49 CFR 172.704",
  readOn: READ_ON,
  title: "49 CFR 172.704, Training requirements for hazardous materials",
  url: `${CFR}/title-49/section-172.704`,
};

export const CA_HARASSMENT: OfficialText = {
  id: "ca-gov-12950-1",
  name: "Government Code 12950.1",
  readOn: READ_ON,
  title: "California Government Code § 12950.1, Sexual harassment training",
  url: `${CALIFORNIA}?lawCode=GOV&sectionNum=12950.1`,
};

export const CA_HARASSMENT_COURSES: OfficialText = {
  id: "ca-crd-training",
  name: "California’s own courses",
  readOn: READ_ON,
  title: "California Civil Rights Department, Sexual harassment prevention training",
  url: "https://calcivilrights.ca.gov/shpt/",
};

export const CA_CLEANERS: OfficialText = {
  id: "ca-labor-1429-5",
  name: "Labor Code 1429.5",
  readOn: READ_ON,
  title: "California Labor Code § 1429.5, Training for property service workers",
  url: `${CALIFORNIA}?lawCode=LAB&sectionNum=1429.5`,
};

export const CA_HOTELS: OfficialText = {
  id: "ca-gov-12950-3",
  name: "Government Code 12950.3",
  readOn: READ_ON,
  title: "California Government Code § 12950.3, Human trafficking awareness training",
  url: `${CALIFORNIA}?lawCode=GOV&sectionNum=12950.3`,
};

export const CA_FOOD: OfficialText = {
  id: "ca-hsc-113948",
  name: "Health and Safety Code 113948",
  readOn: READ_ON,
  title: "California Health and Safety Code § 113948, Food handler cards",
  url: `${CALIFORNIA}?lawCode=HSC&sectionNum=113948`,
};

export const CA_FOOD_MANAGER: OfficialText = {
  id: "ca-hsc-113947-1",
  name: "Health and Safety Code 113947.1",
  readOn: READ_ON,
  title: "California Health and Safety Code § 113947.1, Food safety certification",
  url: `${CALIFORNIA}?lawCode=HSC&sectionNum=113947.1`,
};

export const CA_ALCOHOL: OfficialText = {
  id: "ca-bpc-25682",
  name: "Business and Professions Code 25682",
  readOn: READ_ON,
  title: "California Business and Professions Code § 25682, Alcohol server certification",
  url: `${CALIFORNIA}?lawCode=BPC&sectionNum=25682`,
};

export const CA_SAFETY: OfficialText = {
  id: "ca-8-ccr-3203",
  name: "8 CCR 3203",
  readOn: READ_ON,
  title: "California Code of Regulations, title 8, § 3203, Injury and Illness Prevention Program",
  url: "https://www.dir.ca.gov/title8/3203.html",
};

export const CA_HEAT_INDOORS: OfficialText = {
  id: "ca-8-ccr-3396",
  name: "8 CCR 3396",
  readOn: READ_ON,
  title: "California Code of Regulations, title 8, § 3396, Heat illness in indoor places",
  url: "https://www.dir.ca.gov/title8/3396.html",
};

export const CA_HEAT_OUTDOORS: OfficialText = {
  id: "ca-8-ccr-3395",
  name: "8 CCR 3395",
  readOn: READ_ON,
  title: "California Code of Regulations, title 8, § 3395, Heat illness in outdoor places",
  url: "https://www.dir.ca.gov/title8/3395.html",
};

export const WA_SAFETY: OfficialText = {
  id: "wa-296-800-14020",
  name: "WAC 296-800-14020",
  readOn: READ_ON,
  title: "WAC 296-800-14020, Safety and health training programs",
  url: `${WASHINGTON}/wac/default.aspx?cite=296-800-14020`,
};

export const WA_HEAT: OfficialText = {
  id: "wa-296-62-09560",
  name: "WAC 296-62-09560",
  readOn: READ_ON,
  title: "WAC 296-62-09560, Information and training on outdoor heat",
  url: `${WASHINGTON}/wac/default.aspx?cite=296-62-09560`,
};

export const WA_FOOD: OfficialText = {
  id: "wa-rcw-69-06",
  name: "RCW 69.06",
  readOn: READ_ON,
  title: "RCW 69.06, Food and beverage establishment workers’ permits",
  url: `${WASHINGTON}/rcw/default.aspx?cite=69.06&full=true`,
};

export const WA_ALCOHOL: OfficialText = {
  id: "wa-rcw-66-20-310",
  name: "RCW 66.20.310",
  readOn: READ_ON,
  title: "RCW 66.20.310, Alcohol server permits",
  url: `${WASHINGTON}/rcw/default.aspx?cite=66.20.310`,
};

export const FL_FOOD: OfficialText = {
  id: "fl-509-049",
  name: "Florida Statutes 509.049",
  readOn: READ_ON,
  title: "Florida Statutes § 509.049, Food service employee training",
  url: "https://www.flsenate.gov/Laws/Statutes/2026/509.049",
};

export const FL_HOTELS: OfficialText = {
  id: "fl-509-096",
  name: "Florida Statutes 509.096",
  readOn: READ_ON,
  title: "Florida Statutes § 509.096, Human trafficking awareness training",
  url: "https://www.flsenate.gov/Laws/Statutes/2026/509.096",
};

export const IL_FOOD: OfficialText = {
  id: "il-food-handlers",
  name: "Illinois health department on food handlers",
  readOn: READ_ON,
  title: "Illinois Department of Public Health, Food handler training",
  url: "https://dph.illinois.gov/topics-services/food-safety/food-handler-training.html",
};

export const OR_FOOD: OfficialText = {
  id: "or-food-handlers",
  name: "Oregon health authority on food handlers",
  readOn: READ_ON,
  title: "Oregon Health Authority, Food handler card",
  url: "https://www.oregon.gov/oha/ph/healthyenvironments/foodsafety/pages/cert.aspx",
};

export const OR_ALCOHOL: OfficialText = {
  id: "or-alcohol",
  name: "Oregon’s alcohol service permits",
  readOn: READ_ON,
  title: "Oregon Liquor and Cannabis Commission, Alcohol service permits",
  url: "https://www.oregon.gov/olcc/Pages/alcohol-service-permits.aspx",
};

export const DE_ALCOHOL: OfficialText = {
  id: "de-title-4-chapter-12",
  name: "4 Del. C. chapter 12",
  readOn: READ_ON,
  title: "Delaware Code, title 4, chapter 12, Alcoholic beverage server training",
  url: "https://delcode.delaware.gov/title4/c012/index.html",
};

export const MA_FOOD: OfficialText = {
  id: "ma-105-cmr-590",
  name: "105 CMR 590",
  readOn: READ_ON,
  title: "105 CMR 590.000, Massachusetts sanitation standards for food establishments",
  url: "https://www.mass.gov/doc/105-cmr-590-state-sanitary-code-chapter-x-minimum-sanitation-standards-for-food-establishments/download",
};

export const NYC_FOOD: OfficialText = {
  id: "nyc-health-code-81",
  name: "NYC Health Code 81.15",
  readOn: READ_ON,
  title: "New York City Health Code § 81.15, Food protection course",
  url: "https://www.nyc.gov/assets/doh/downloads/pdf/about/healthcode/health-code-article81.pdf",
};

export const DC_FOOD: OfficialText = {
  id: "dc-food-manager",
  name: "D.C. on food managers",
  readOn: READ_ON,
  title: "District of Columbia, Food manager’s certificate details",
  url: "https://dlcp.dc.gov/service/dc-health-food-manager%E2%80%99s-certificate-details",
};

export const NYC_SITES: OfficialText = {
  id: "nyc-site-safety",
  name: "New York City’s site safety training",
  readOn: READ_ON,
  title: "New York City Department of Buildings, Site safety training cards",
  url: "https://www.nyc.gov/site/buildings/safety/sst-worker-information.page",
};

export const NY_WAREHOUSES: OfficialText = {
  id: "ny-labor-789",
  name: "Labor Law 789",
  readOn: READ_ON,
  title: "New York Labor Law § 789, Injury reduction program",
  url: "https://www.nysenate.gov/legislation/laws/LAB/789",
};

export const NY_WAREHOUSE_SIZES: OfficialText = {
  id: "ny-labor-780",
  name: "Labor Law 780",
  readOn: READ_ON,
  title: "New York Labor Law § 780, Definitions for warehouse work",
  url: "https://www.nysenate.gov/legislation/laws/LAB/780",
};

export const NY_HOTELS: OfficialText = {
  id: "ny-gbs-205",
  name: "General Business Law 205",
  readOn: READ_ON,
  title: "New York General Business Law § 205, Human trafficking awareness and training",
  url: "https://www.nysenate.gov/legislation/laws/GBS/205",
};

export const MN_HOTELS: OfficialText = {
  id: "mn-157-177",
  name: "Minnesota Statutes 157.177",
  readOn: READ_ON,
  title: "Minnesota Statutes § 157.177, Sex trafficking prevention training",
  url: "https://www.revisor.mn.gov/statutes/cite/157.177",
};

export const VA_HOTELS: OfficialText = {
  id: "va-35-1-15-1",
  name: "Code of Virginia 35.1-15.1",
  readOn: READ_ON,
  title: "Code of Virginia § 35.1-15.1, Required human trafficking training",
  url: "https://law.lis.virginia.gov/vacode/title35.1/chapter2/section35.1-15.1/",
};

export const MD_HOTELS: OfficialText = {
  id: "md-lodging",
  name: "Maryland on training in hotels",
  readOn: READ_ON,
  title: "Maryland Department of Labor, Human trafficking training for lodging establishments",
  url: "https://labor.maryland.gov/aboutdllr/lodgingreqs.shtml",
};

export const ME_SCREENS: OfficialText = {
  id: "me-26-252",
  name: "26 MRSA 252",
  readOn: READ_ON,
  title: "Maine Revised Statutes, title 26, § 252, Education and training of terminal operators",
  url: "https://legislature.maine.gov/statutes/26/title26sec252.html",
};

export const ME_SCREEN_WORDS: OfficialText = {
  id: "me-26-251",
  name: "26 MRSA 251",
  readOn: READ_ON,
  title: "Maine Revised Statutes, title 26, § 251, Definitions of terminals and operators",
  url: "https://legislature.maine.gov/statutes/26/title26sec251.html",
};

export const FDA_STATE_CODES: OfficialText = {
  id: "fda-state-food-codes",
  name: "Each state’s food rules, from the FDA",
  readOn: READ_ON,
  title: "FDA, State retail and food service codes and regulations by state",
  url: "https://www.fda.gov/food/fda-food-code/state-retail-and-food-service-codes-and-regulations-state",
};

export const NIH_ALCOHOL: OfficialText = {
  id: "nih-alcohol-server-training",
  name: "National Institutes of Health on server training laws",
  readOn: READ_ON,
  title: "CollegeAIM, Responsible beverage service training laws",
  url: "https://www.collegedrinkingprevention.gov/collegeaim/environmental-strategies/enact-responsible-beverage-service-training-laws",
};

export const DHS_HOTELS: OfficialText = {
  id: "dhs-hotels",
  name: "Homeland Security’s material for hotels",
  readOn: READ_ON,
  title: "Department of Homeland Security, Blue Campaign for the hospitality industry",
  url: "https://www.dhs.gov/blue-campaign/hospitalityindustry",
};
