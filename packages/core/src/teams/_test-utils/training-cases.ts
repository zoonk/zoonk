import { randomUUID } from "node:crypto";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { type CapabilityCase } from "./capability-case";

const RUN = ["maya", "victor"] as const;
const WRITE = [...RUN, "writer"] as const;

export const TRAINING_CASES: Partial<Record<string, CapabilityCase>> = {
  addDocumentAddress: {
    can: WRITE,
    input: () => ({ url: `https://finch.example/${randomUUID()}` }),
  },
  addDocumentFile: {
    can: WRITE,
    input: ({ organizationId }) => ({
      fileName: "Refunds.pdf",
      pathname: getSourceUploadPathname({ fileName: "Refunds.pdf", userId: organizationId }),
    }),
  },
  addLanguage: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ language: "pt", requestId: randomUUID(), trainingId }),
  },
  addLesson: {
    can: WRITE,
    input: ({ draft }) => ({
      requestId: randomUUID(),
      title: "Lock up",
      trainingId: draft.trainingId,
    }),
  },
  addPoints: {
    can: WRITE,
    input: ({ draft }) => ({ pointIds: [draft.pointId], trainingId: draft.trainingId }),
  },
  addWordsLanguage: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ language: "pt", trainingId }),
  },
  answerCourseQuestion: {
    can: WRITE,
    input: ({ draft }) => ({
      answer: "We do",
      questionId: draft.questionId,
      trainingId: draft.trainingId,
    }),
  },
  approveEdition: {
    can: WRITE,
    input: ({ draft: { spanishId, trainingId } }) => ({ editionId: spanishId, trainingId }),
  },
  approveTraining: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  askColleague: {
    can: WRITE,
    input: ({ draft, people }) => ({
      personId: people.leo.id,
      questionId: draft.unansweredId,
      trainingId: draft.trainingId,
    }),
  },
  askToSign: { can: WRITE, input: ({ draft }) => ({ documentId: draft.addressId }) },
  changeInWords: {
    can: WRITE,
    input: ({ draft: { lessonId, trainingId } }) => ({
      lessonId,
      trainingId,
      words: "Say what to do if they don't remember the day.",
    }),
  },
  changeTraining: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ isOpen: false, trainingId }),
  },
  checkCourse: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  countLessonsToAdd: {
    can: WRITE,
    input: ({ draft }) => ({ pointIds: [draft.pointId], trainingId: draft.trainingId }),
  },
  declineProposal: {
    can: WRITE,
    input: ({ draft }) => ({ proposalId: draft.proposalId, why: "Not now" }),
  },
  dropCourseChanges: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  findColleagues: { can: WRITE, input: () => ({ search: "le" }) },
  hideNamesFromAi: { can: ["victor"], input: () => ({}) },
  letAiPropose: { can: RUN, input: () => ({ allowed: true }) },
  listDocuments: { can: WRITE, input: () => ({}) },
  listPictures: { can: WRITE, input: () => ({}) },
  listPoints: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  listProposals: { can: WRITE, input: () => ({}) },
  listTrainings: { can: WRITE, input: () => ({}) },
  makeSentSituation: { can: WRITE, input: () => ({ page: READY_SITUATIONS[0]?.page }) },
  markLessonRead: {
    can: WRITE,
    input: ({ draft: { lessonId, trainingId } }) => ({ lessonId, trainingId }),
  },
  openDocumentUpload: { can: WRITE, input: () => ({ fileName: "Refunds.pdf" }) },
  openProposalPart: {
    can: WRITE,
    input: ({ draft: { proposalId } }) => ({ partId: proposalId, proposalId }),
  },
  publishCourseChanges: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ news: null, trainingId }),
  },
  readDocumentAgain: { can: WRITE, input: ({ draft }) => ({ documentId: draft.addressId }) },
  retireTraining: { can: RUN, input: ({ draft }) => ({ trainingId: draft.lawTrainingId }) },
  // Words no course has: the public library is every file's, and says nothing of anybody.
  searchLibrary: { can: WRITE, input: () => ({ words: "zzqxv" }) },
  seeCourseChanges: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  seeDocumentFile: { can: WRITE, input: ({ draft }) => ({ documentId: draft.fileId }) },
  seeDocumentPage: { can: WRITE, input: ({ draft }) => ({ documentId: draft.addressId }) },
  seeLibraryCourse: {
    can: WRITE,
    input: ({ draft }) => ({ chapterId: draft.library.chapterIds[0] }),
  },
  seeOwnAi: { can: WRITE, input: () => ({}) },
  seeProposal: { can: WRITE, input: ({ draft: { proposalId } }) => ({ proposalId }) },
  seeTraining: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  seeWhatFits: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  seeWorkplace: { can: WRITE, input: () => ({}) },
  seeWritingCost: { can: WRITE, input: () => ({}) },
  setCourseMark: { can: WRITE, input: ({ draft: { trainingId } }) => ({ mark: null, trainingId }) },
  setCoursePolicy: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ documentId: null, trainingId }),
  },
  setOpeningPractice: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({
      practice: { readyId: READY_SITUATIONS[1]?.id },
      trainingId,
    }),
  },
  settlePoints: {
    can: WRITE,
    input: ({ draft }) => ({ as: "open", pointIds: [draft.pointId], trainingId: draft.trainingId }),
  },
  showNamesToAi: { can: ["victor"], input: () => ({}) },
  skipUnreadPages: { can: WRITE, input: ({ draft }) => ({ documentId: draft.addressId }) },
  startBlankCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Close the shop" }),
  },
  startCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Refunds", words: "give refunds" }),
  },
  takeLibraryCourse: {
    can: WRITE,
    input: ({
      draft: {
        library: { chapterIds, courseId },
      },
    }) => ({ chapterIds, courseId, title: "Excel for everyday work" }),
  },
  takeOutDocument: { can: WRITE, input: ({ draft }) => ({ documentId: draft.oldDocumentId }) },
  updateLanguage: {
    can: WRITE,
    input: ({ draft }) => ({ editionId: draft.spanishId, trainingId: draft.trainingId }),
  },
  writeCourse: {
    can: WRITE,
    input: ({ draft: { lessonId, trainingId } }) => ({ lessonIds: [lessonId], trainingId }),
  },
  writeCourseTest: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  writeWhatFailed: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
};
