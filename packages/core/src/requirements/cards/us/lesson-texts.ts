/** Pages our lessons stand on beyond what the law itself asks: a phone, a deadline, a crime's own article. */
import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

export const NY_MODEL_POLICY: OfficialText = {
  articles: {
    "Model policy":
      "Every employer in the New York State is required to adopt a sexual harassment prevention policy.",
  },
  id: "ny-model-policy",
  name: "New York State’s model policy on harassment",
  readOn: "2026-12-24",
  title: "Sexual Harassment Prevention Model Policy and Training",
  url: "https://www.ny.gov/combating-sexual-harassment-workplace/sexual-harassment-prevention-model-policy-and-training",
};

export const NY_REPORT: OfficialText = {
  articles: {
    "phone and deadline": "you have three years from the date of the most recent incident",
  },
  id: "ny-report",
  name: "Reporting to New York State",
  readOn: "2026-12-24",
  title: "New York State Division of Human Rights: Report Discrimination",
  url: "https://dhr.ny.gov/report",
};

export const NYC_COMPLAINTS: OfficialText = {
  articles: { "how to report": "call 311 or (212) 416-0197" },
  id: "nyc-complaints",
  name: "Reporting to New York City",
  readOn: "2026-12-24",
  title: "NYC Commission on Human Rights: Complaint Process",
  url: "https://www.nyc.gov/site/cchr/enforcement/complaint-process.page",
};

export const EEOC_TIME_LIMITS: OfficialText = {
  articles: {
    "180 or 300 days":
      "you need to file a charge within 180 calendar days from the day the discrimination took place. The 180 calendar day filing deadline is extended to 300 calendar days",
    "300 days":
      "The 180 calendar day filing deadline is extended to 300 calendar days if a state or local agency enforces a law that prohibits employment discrimination on the same basis.",
  },
  id: "eeoc-time-limits",
  name: "The EEOC’s time limits",
  readOn: "2026-12-24",
  title: "U.S. Equal Employment Opportunity Commission: Time Limits For Filing A Charge",
  url: "https://www.eeoc.gov/time-limits-filing-charge",
};

export const EEOC_FILING: OfficialText = {
  articles: {
    "1-800-669-4000": "please contact 1-800-669-4000 to ask for an immediate interview.",
  },
  id: "eeoc-filing",
  name: "How to file with the EEOC",
  readOn: "2026-12-24",
  title:
    "U.S. Equal Employment Opportunity Commission: How to File a Charge of Employment Discrimination",
  url: "https://www.eeoc.gov/how-file-charge-employment-discrimination",
};

export const IL_HELPLINE: OfficialText = {
  articles: { "877-236-7703": "877-236-7703" },
  id: "il-helpline",
  name: "Illinois’ helpline",
  readOn: "2026-12-24",
  title: "Illinois Sexual Harassment and Discrimination Helpline",
  url: "https://shdh.illinois.gov/",
};

export const IL_FILING: OfficialText = {
  articles: { "2 years": "Most cases must be filed within 2 years of the discrimination." },
  id: "il-filing",
  name: "Filing a charge in Illinois",
  readOn: "2026-12-24",
  title: "Illinois Department of Human Rights: Information for Filers",
  url: "https://dhr.illinois.gov/charge-process/filers.html",
};

export const IL_OFFICES: OfficialText = {
  articles: { "312-814-6200": "(312) 814-6200" },
  id: "il-offices",
  name: "Illinois’ human rights offices",
  readOn: "2026-12-24",
  title: "Illinois Department of Human Rights: Contact IDHR",
  url: "https://dhr.illinois.gov/about-us/contact-idhr.html",
};

export const CT_COMPLAINTS: OfficialText = {
  articles: {
    "300 days":
      "A formal complaint must be filed with CHRO within 300 days of the discriminatory act.",
  },
  id: "ct-complaints",
  name: "Filing a complaint in Connecticut",
  readOn: "2026-12-24",
  title: "Connecticut Commission on Human Rights and Opportunities: File a Complaint",
  url: "https://portal.ct.gov/chro/file-complaint",
};

export const DE_DISCRIMINATION: OfficialText = {
  articles: { "302-761-8200": "302-761-8200" },
  id: "de-discrimination",
  name: "Delaware’s Office of Anti-Discrimination",
  readOn: "2026-12-24",
  title: "Delaware Department of Labor: Discrimination",
  url: "https://labor.delaware.gov/divisions/industrial-affairs/discrimination/",
};

export const DE_CHAPTER_7: OfficialText = {
  articles: {
    "300 days":
      "shall first file a charge of discrimination within 300 days of the alleged unlawful employment practice or its discovery",
  },
  id: "de-title-19-chapter-7",
  name: "Delaware’s law on discrimination at work",
  readOn: "2026-12-24",
  title: "Delaware Code, Title 19, Chapter 7, Subchapter II",
  url: "https://delcode.delaware.gov/title19/c007/sc02/index.html",
};

export const ME_4611: OfficialText = {
  articles: {
    "300 days, under oath":
      "a complaint must be filed with the commission not more than 300 days after the alleged act of unlawful discrimination.",
  },
  id: "me-title-5-4611",
  name: "Maine, Title 5, section 4611",
  readOn: "2026-12-24",
  title: "Maine Revised Statutes, Title 5, § 4611, Complaint",
  url: "https://legislature.maine.gov/statutes/5/title5sec4611.html",
};

export const SEXUAL_ASSAULT_HOTLINE: OfficialText = {
  articles: {
    "800-656-4673": "Call 800-656-4673. Staff is available 24 hours a day, 7 days a week.",
  },
  id: "womens-health-help",
  name: "The national sexual assault hotline",
  readOn: "2026-12-24",
  title: "Office on Women’s Health: Get help",
  url: "https://www.womenshealth.gov/relationships-and-safety/get-help",
};

export const CFR_16_682: OfficialText = {
  articles: {
    "(b)":
      "Reasonable measures to protect against unauthorized access to or use of consumer information in connection with its disposal",
  },
  id: "cfr-16-682-3",
  name: "16 CFR 682.3",
  readOn: "2026-12-24",
  title: "16 CFR 682.3, Proper disposal of consumer information",
  url: "https://www.ecfr.gov/current/title-16/section-682.3",
};

export const CA_CCPA_ANSWERS: OfficialText = {
  articles: {
    "45 days, 15 business days":
      "Businesses must respond to your request within 45 calendar days. … up to a maximum of 15 business days",
  },
  id: "ca-ccpa-answers",
  name: "California’s answers on privacy rights",
  readOn: "2026-12-24",
  title: "California Department of Justice: California Consumer Privacy Act (CCPA)",
  url: "https://oag.ca.gov/privacy/ccpa",
};

export const CISA_PASSWORDS: OfficialText = {
  articles: {
    "16 characters":
      "Use a different, randomly generated password of at least 16 characters for every account.",
  },
  id: "cisa-passwords",
  name: "CISA on strong passwords",
  readOn: "2026-12-24",
  title: "Cybersecurity and Infrastructure Security Agency: Use Strong Passwords",
  url: "https://www.cisa.gov/secure-our-world/use-strong-passwords",
};

export const CISA_SOCIAL: OfficialText = {
  articles: {
    "caller ID":
      "VoIP easily allows caller identity (ID) to be spoofed, which can take advantage of the public's misplaced trust in the security of phone services",
  },
  id: "cisa-social-engineering",
  name: "CISA on calls and messages that trick people",
  readOn: "2026-12-24",
  title:
    "Cybersecurity and Infrastructure Security Agency: Avoiding Social Engineering and Phishing Attacks",
  url: "https://www.cisa.gov/news-events/news/avoiding-social-engineering-and-phishing-attacks",
};

export const CA_VIOLENCE_GUIDE: OfficialText = {
  articles: {
    "15 calendar days": "for examination and copying within 15 calendar days of a request.",
    "Model written plan":
      "Model written Workplace Violence Prevention Plan for General Industry (Non-Health Care settings) , which is available for use by employers as a resource guide.",
    "adoption by December 31, 2026":
      "OSHSB is required to adopt the standard no later than December 31, 2026.",
  },
  id: "ca-violence-guide",
  name: "Cal/OSHA on violence at work",
  readOn: "2026-12-24",
  title: "Cal/OSHA: Workplace Violence Prevention for General Industry",
  url: "https://www.dir.ca.gov/dosh/Workplace-Violence/General-Industry.html",
};

export const CA_VIOLENCE_DRAFTS: OfficialText = {
  articles: { "drafts of 2026": "Please submit your comments by August 17, 2026" },
  id: "ca-violence-drafts",
  name: "Cal/OSHA’s drafts of the new rule",
  readOn: "2026-12-24",
  title: "Cal/OSHA: Workplace Violence Prevention in General Industry, new section 3343",
  url: "https://www.dir.ca.gov/dosh/doshreg/Workplace-Violence-in-General-Industry/",
};
