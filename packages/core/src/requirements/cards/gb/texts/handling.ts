import { type OfficialText } from "../../../requirement-contract";
import { GREAT_BRITAIN, NORTHERN_IRELAND } from "../places";

export const HANDLING: OfficialText = {
  articles: {
    "2(1)":
      "any transporting or supporting of a load (including the lifting, putting down, pushing, pulling, carrying or moving thereof) by hand or by bodily force",
    "4(1)(b)":
      "make a suitable and sufficient assessment of all such manual handling operations to be undertaken by them … take appropriate steps to provide any of those employees who are undertaking any such manual handling operations with general indications and, where it is reasonably practicable to do so, precise information on— (aa) the weight of each load",
  },
  id: "manual-handling-1992",
  name: "Manual Handling Operations Regulations 1992",
  place: GREAT_BRITAIN,
  readOn: "2026-12-26",
  title: "Manual Handling Operations Regulations 1992",
  url: "https://www.legislation.gov.uk/uksi/1992/2793/contents",
};

export const HANDLING_NORTHERN_IRELAND: OfficialText = {
  articles: {
    "4(1)(b)":
      "make a suitable and sufficient assessment of all such manual handling operations to be undertaken by them … take appropriate steps to provide any of those employees who are undertaking any such manual handling operations with general indications and, where it is reasonably practicable to do so, precise information on- (aa) the weight of each load",
  },
  id: "manual-handling-northern-ireland",
  name: "Manual Handling Operations Regulations (Northern Ireland) 1992",
  place: NORTHERN_IRELAND,
  readOn: "2026-12-26",
  title: "Manual Handling Operations Regulations (Northern Ireland) 1992",
  url: "https://www.legislation.gov.uk/nisr/1992/535/pdfs/nisr_19920535_en.pdf",
};

export const HSE_HANDLING: OfficialText = {
  articles: {
    Overview:
      "A load can be an object, person or animal. … The weight of a load is important, though the law does not set specific weight limits.",
  },
  id: "hse-manual-handling",
  name: "HSE on moving things by hand",
  readOn: "2026-12-26",
  title: "Manual handling at work: Overview",
  url: "https://www.hse.gov.uk/msd/manual-handling/index.htm",
};

export const HSE_HANDLING_TRAINING: OfficialText = {
  articles: {
    Training:
      "Training should be relevant to the type of work carried out and should cover: … manual handling risk factors and how injuries can happen … how to use mechanical aids … how to carry out safe manual handling, including good handling techniques … practical work so the trainer can identify anything the trainee is not doing safely and put it right",
  },
  id: "hse-manual-handling-training",
  name: "HSE on training to move things by hand",
  readOn: "2026-12-26",
  title: "Manual handling at work: Training",
  url: "https://www.hse.gov.uk/msd/manual-handling/training.htm",
};

export const HSE_CARE_HOMES: OfficialText = {
  articles: {
    "3.22":
      "Your assessments should identify what training and instruction is needed to ensure employees are competent in moving, handling and safe use of equipment.",
    "3.23":
      "The nature of some of the tasks and equipment mean the training will need to include practical instructions, demonstrations and practice, eg safe use of a hoist and sling, or coordinating a two-person handling task.",
    "3.24":
      "Monitoring should include checks that staff are using safe practices and should identify whether further instruction, training and/or supervision are required.",
    "Key points to consider":
      "Do you have person-centred moving and handling plans in place? … Are plans reviewed periodically, and when the person’s needs change",
  },
  id: "hse-care-homes",
  name: "HSE on safety in care homes",
  readOn: "2026-12-26",
  title: "Health and safety in care homes (HSG220)",
  url: "https://www.hse.gov.uk/pubns/priced/hsg220.pdf",
};
