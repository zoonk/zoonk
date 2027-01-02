import { type OfficialText } from "../../../requirement-contract";

export const HIPAA_ACCESS_2026: OfficialText = {
  articles: {
    "164.524(b)(2), from July 19, 2027":
      "no more than 15 calendar days after receipt of the request (reduced from the current 30 days) … Persons subject to this regulation must comply with the applicable requirements of this final rule by July 19, 2027.",
  },
  id: "hipaa-access-2026",
  name: "2026 change to the HIPAA Privacy Rule",
  readOn: "2026-12-23",
  title: "HIPAA Privacy Rule: Changes To Support Coordinated Care, 91 FR 74848",
  url: "https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce",
};

export const HIPAA_BREACH: OfficialText = {
  articles: {
    "164.404(a)(2) and 164.410(a)(2)":
      "a breach shall be treated as discovered by a covered entity as of the first day on which such breach is known to the covered entity",
  },
  id: "hipaa-breach",
  name: "HIPAA Breach Notification Rule",
  readOn: "2026-12-23",
  title: "45 CFR Part 164, Subpart D, Notification in the case of breach",
  url: "https://www.ecfr.gov/current/title-45/part-164/subpart-D",
};

export const HIPAA_DEFINITIONS: OfficialText = {
  articles: {
    "covered entity, business associate and workforce":
      "Covered entity means: (1) A health plan. (2) A health care clearinghouse. (3) A health care provider who transmits any health information in electronic form in connection with a transaction covered by this subchapter. … Workforce means employees, volunteers, trainees, and other persons whose conduct, in the performance of work for a covered entity or business associate, is under the direct control of such covered entity or business associate",
    transaction:
      "Transaction means the transmission of information between two parties to carry out financial or administrative activities related to health care. It includes the following types of information transmissions: (1) Health care claims or equivalent encounter information. … (6) Eligibility for a health plan. … (8) Referral certification and authorization.",
  },
  id: "hipaa-definitions",
  name: "HIPAA definitions",
  readOn: "2026-12-23",
  title: "45 CFR § 160.103, Definitions",
  url: "https://www.ecfr.gov/current/title-45/section-160.103",
};

export const HIPAA_PRIVACY: OfficialText = {
  articles: {
    "164.502(a)":
      "A covered entity or business associate may not use or disclose protected health information, except as permitted or required",
    "164.502(b)":
      "must make reasonable efforts to limit protected health information to the minimum necessary to accomplish the intended purpose of the use, disclosure, or request.",
    "164.524":
      "an individual has a right of access to inspect and obtain a copy of protected health information about the individual",
    "164.526":
      "An individual has the right to have a covered entity amend protected health information",
    "164.530(a)":
      "a contact person or office who is responsible for receiving complaints under this section",
    "164.530(b)":
      "A covered entity must train all members of its workforce on the policies and procedures with respect to protected health information",
    "164.530(b)(1)":
      "A covered entity must train all members of its workforce on the policies and procedures with respect to protected health information required by this subpart and subpart D of this part , as necessary and appropriate for the members of the workforce to carry out their functions within the covered entity.",
    "164.530(b)(2)(i)(B)":
      "to each new member of the workforce within a reasonable period of time after the person joins the covered entity's workforce",
    "164.530(b)(2)(i)(C)":
      "To each member of the covered entity's workforce whose functions are affected by a material change in the policies or procedures … within a reasonable period of time after the material change becomes effective",
    "164.530(b)(2)(ii) and (j)(2)":
      "A covered entity must document that the training as described in paragraph (b)(2)(i) of this section has been provided … for six years from the date of its creation or the date when it last was in effect, whichever is later.",
    "164.530(c)":
      "A covered entity must reasonably safeguard protected health information from any intentional or unintentional use or disclosure",
    "164.530(d)":
      "process for individuals to make complaints concerning the covered entity's policies and procedures",
    "164.530(e)":
      "A covered entity must have and apply appropriate sanctions against members of its workforce who fail to comply",
    "164.530(i)":
      "A covered entity must change its policies and procedures as necessary and appropriate to comply with changes in the law",
  },
  id: "hipaa-privacy",
  name: "HIPAA Privacy Rule",
  readOn: "2026-12-23",
  title: "45 CFR Part 164, Subpart E, Privacy of individually identifiable health information",
  url: "https://www.ecfr.gov/current/title-45/part-164/subpart-E",
};

export const HIPAA_SECURITY: OfficialText = {
  articles: {
    "164.308(a)(5)":
      "Procedures for guarding against, detecting, and reporting malicious software.",
    "164.308(a)(5)(i)":
      "Implement a security awareness and training program for all members of its workforce (including management).",
    "164.308(a)(5)(ii)(A)": "Periodic security updates.",
  },
  id: "hipaa-security",
  name: "HIPAA Security Rule",
  readOn: "2026-12-23",
  title: "45 CFR Part 164, Subpart C, Security of electronic protected health information",
  url: "https://www.ecfr.gov/current/title-45/part-164/subpart-C",
};
