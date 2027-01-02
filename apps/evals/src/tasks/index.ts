import { type RegisteredTask } from "@/lib/types";
import { activityHintTask } from "./activity-hint/task";
import { alphabetLessonFixTask } from "./alphabet-lesson-fix/task";
import { alphabetLessonTask } from "./alphabet-lesson/task";
import { answerFromMaterialTask } from "./answer-from-material/task";
import { assessPronunciationTask } from "./assess-pronunciation/task";
import { backgroundPlacementTask } from "./background-placement/task";
import { brandPageKindTask } from "./brand-page-kind/task";
import { brandSiteKindTask } from "./brand-site-kind/task";
import { callGoodbyeTask } from "./call-goodbye/task";
import { changeSchoolClassTask } from "./change-school-class/task";
import { changesLineTask } from "./changes-line/task";
import { changingFactsTask } from "./changing-facts/task";
import { checkBrandAddressTask } from "./check-brand-address/task";
import { checkCitedFactsTask } from "./check-cited-facts/task";
import { checkClipEndingTask } from "./check-clip-ending/task";
import { checkClipReadingTask } from "./check-clip-reading/task";
import { checkExamReadingTask } from "./check-exam-reading/task";
import { checkLevelTestQuestionsTask } from "./check-level-test-questions/task";
import { checkPagePictureTask } from "./check-page-picture/task";
import { checkPageWordsTask } from "./check-page-words/task";
import { checkRecallOverlapTask } from "./check-recall-overlap/task";
import { checkScreenFigureTask } from "./check-screen-figure/task";
import { checkSentenceOrdersTask } from "./check-sentence-orders/task";
import { checkWordPronunciationTask } from "./check-word-pronunciation/task";
import { citeMaterialTask } from "./cite-material/task";
import { compareReleaseLessonsTask } from "./compare-release-lessons/task";
import { conversationFeedbackTask } from "./conversation-feedback/task";
import { conversationScenarioTask } from "./conversation-scenario/task";
import { courseDetailsTask } from "./course-details/task";
import { courseIconTask } from "./course-icon/task";
import { courseOutlineTask } from "./course-outline/task";
import { coverageCheckTask } from "./coverage-check/task";
import { describeBrandTask } from "./describe-brand/task";
import { draftLessonFromRecordingTask } from "./draft-lesson-from-recording/task";
import { drawFigureTask } from "./draw-figure/task";
import { drawLessonTask } from "./draw-lesson/task";
import { examIdentityDecisionTask } from "./exam-identity-decision/task";
import { examSpeakingCardTask } from "./exam-speaking-card/task";
import { exampleLinesTask } from "./example-lines/task";
import { explainSpokenAnswerTask } from "./explain-spoken-answer/task";
import { explainWrongAnswerTask } from "./explain-wrong-answer/task";
import { extractExamBlueprintTask } from "./extract-exam-blueprint/task";
import { extractQuestionFormatsTask } from "./extract-question-formats/task";
import { findBoardTopicFrequencyTask } from "./find-board-topic-frequency/task";
import { findChangedLessonsTask } from "./find-changed-lessons/task";
import { findChoiceOptionsTask } from "./find-choice-options/task";
import { findCourseWeightsTask } from "./find-course-weights/task";
import { findDataTableTask } from "./find-data-table/task";
import { findDomainSharesTask } from "./find-domain-shares/task";
import { findExamDateTask } from "./find-exam-date/task";
import { findExamDaysTask } from "./find-exam-days/task";
import { findExamPayTask } from "./find-exam-pay/task";
import { findExamRolesTask } from "./find-exam-roles/task";
import { findFileTopicsTask } from "./find-file-topics/task";
import { findNoticeDocumentsTask } from "./find-notice-documents/task";
import { findOfficialSourcesTask } from "./find-official-sources/task";
import { findOnBrandSiteTask } from "./find-on-brand-site/task";
import { findPartNumbersTask } from "./find-part-numbers/task";
import { findProductPagesTask } from "./find-product-pages/task";
import { findRoleBrandTask } from "./find-role-brand/task";
import { findSubjectQuestionsTask } from "./find-subject-questions/task";
import { findTargetCutoffTask } from "./find-target-cutoff/task";
import { findTopicFrequencyTask } from "./find-topic-frequency/task";
import { findWrittenTaskSubjectsTask } from "./find-written-task-subjects/task";
import { generateItemsTask } from "./generate-items/task";
import { generateMockItemsTask } from "./generate-mock-items/task";
import { goalConnectionsTask } from "./goal-connections/task";
import { goalOpeningTask } from "./goal-opening/task";
import { goalSpecificityTask } from "./goal-specificity/task";
import { goalTutorNewGoalTask } from "./goal-tutor-new-goal/task";
import { goalTutorSearchWordsTask } from "./goal-tutor-search-words/task";
import { goalTutorSearchTask } from "./goal-tutor-search/task";
import { goalTutorTask } from "./goal-tutor/task";
import { gradeEssayTask } from "./grade-essay/task";
import { gradeReplyTask } from "./grade-reply/task";
import { gradeTypedAnswerTask } from "./grade-typed-answer/task";
import { groupBrandTicketsTask } from "./group-brand-tickets/task";
import { iconMatchTask } from "./icon-match/task";
import { imageCheckTask } from "./image-check/task";
import { imageChoiceTask } from "./image-choice/task";
import { imageInputSafetyRewriteTask } from "./image-input-safety-rewrite/task";
import { imageSceneTask } from "./image-scene/task";
import { judgeTaughtPartsTask } from "./judge-taught-parts/task";
import { languageAudioTask } from "./language-audio/task";
import { languageLessonActivitiesTask } from "./language-lesson-activities/task";
import { languageLessonCheckTask } from "./language-lesson-check/task";
import { languageLessonFixTask } from "./language-lesson-fix/task";
import { languageLessonTipTask } from "./language-lesson-tip/task";
import { languageLessonTask } from "./language-lesson/task";
import { languageSentenceOrdersTask } from "./language-sentence-orders/task";
import { lessonBriefTask } from "./lesson-brief/task";
import { lessonCoversTask } from "./lesson-covers/task";
import { lessonDiagramTask } from "./lesson-diagram/task";
import { lessonFixTask } from "./lesson-fix/task";
import { lessonIconTask } from "./lesson-icon/task";
import { lessonImageTask } from "./lesson-image/task";
import { lessonLawsTask } from "./lesson-laws/task";
import { lessonMapCheckTask } from "./lesson-map-check/task";
import { lessonMapTask } from "./lesson-map/task";
import { lessonMarksTask } from "./lesson-marks/task";
import { lessonPictureTask } from "./lesson-picture/task";
import { lessonQualityCheckTask } from "./lesson-quality-check/task";
import { lessonQuestionTask } from "./lesson-question/task";
import { lessonSpecTask } from "./lesson-spec/task";
import { lessonWriterTask } from "./lesson-writer/task";
import { levelTestBankTask } from "./level-test-bank/task";
import { levelTestConfirmationsTask } from "./level-test-confirmations/task";
import { libraryIdentityDecisionTask } from "./library-identity-decision/task";
import { librarySearchTermsTask } from "./library-search-terms/task";
import { liveConversationTask } from "./live-conversation/task";
import { markPracticeLineTask } from "./mark-practice-line/task";
import { matchClipReadingTask } from "./match-clip-reading/task";
import { matchFileLessonsTask } from "./match-file-lessons/task";
import { matchListColumnsTask } from "./match-list-columns/task";
import { matchOpeningSkillsTask } from "./match-opening-skills/task";
import { matchSpokenAnswerTask } from "./match-spoken-answer/task";
import { memberCoverageTask } from "./member-coverage/task";
import { memoryExtractionTask } from "./memory-extraction/task";
import { memoryGateTask } from "./memory-gate/task";
import { memoryReconcileTask } from "./memory-reconcile/task";
import { memoryRelevanceTask } from "./memory-relevance/task";
import { mindMapCheckTask } from "./mind-map-check/task";
import { mindMapImageTask } from "./mind-map-image/task";
import { mindMapRequestTask } from "./mind-map-request/task";
import { mindMapStructureTask } from "./mind-map-structure/task";
import { mindMapTopicTask } from "./mind-map-topic/task";
import { mistakeCauseTask } from "./mistake-cause/task";
import { mistakePatternTask } from "./mistake-pattern/task";
import { nameDataTask } from "./name-data/task";
import { nameTopicsTask } from "./name-topics/task";
import { ownMaterialTask } from "./own-material/task";
import { pastQuestionsTask } from "./past-questions/task";
import { pickCompanyPagesTask } from "./pick-company-pages/task";
import { pickLawArticlesTask } from "./pick-law-articles/task";
import { pictureNeedTask } from "./picture-need/task";
import { placeDocumentPointsTask } from "./place-document-points/task";
import { placementItemsTask } from "./placement-items/task";
import { planEditIntentTask } from "./plan-edit-intent/task";
import { planSchoolUnitTask } from "./plan-school-unit/task";
import { practiceChatTask } from "./practice-chat/task";
import { practitionerAudienceTask } from "./practitioner-audience/task";
import { questionGeneralityTask } from "./question-generality/task";
import { quickExplanationTask } from "./quick-explanation/task";
import { readAsStudentTask } from "./read-as-student/task";
import { readCertificatePhotoTask } from "./read-certificate-photo/task";
import { readCvTask } from "./read-cv/task";
import { readDataTableTask } from "./read-data-table/task";
import { readDocumentPointsTask } from "./read-document-points/task";
import { readJobPostingTask } from "./read-job-posting/task";
import { readProductPagesTask } from "./read-product-pages/task";
import { readSchoolQuestionTask } from "./read-school-question/task";
import { readStudentWritingTask } from "./read-student-writing/task";
import { readSubjectTopicsTask } from "./read-subject-topics/task";
import { readWrittenGradingTask } from "./read-written-grading/task";
import { researchPlanTask } from "./research-plan/task";
import { reviewHeardLessonTask } from "./review-heard-lesson/task";
import { reviewPracticeTask } from "./review-practice/task";
import { reviewSchoolClassTask } from "./review-school-class/task";
import { reviewWritingTaskTask } from "./review-writing-task/task";
import { rewriteLessonLineTask } from "./rewrite-lesson-line/task";
import { romanizeSpeechTask } from "./romanize-speech/task";
import { sketchFeedbackTask } from "./sketch-feedback/task";
import { skillGraphTask } from "./skill-graph/task";
import { skillLessonOrderTask } from "./skill-lesson-order/task";
import { skillLevelsTask } from "./skill-levels/task";
import { solveItemsTask } from "./solve-items/task";
import { sourceChangeNoticeTask } from "./source-change-notice/task";
import { sourceResearchPlanTask } from "./source-research-plan/task";
import { speakingMockScenarioTask } from "./speaking-mock-scenario/task";
import { speakingScoreTask } from "./speaking-score/task";
import { statuteDrillsTask } from "./statute-drills/task";
import { studentDangerTask } from "./student-danger/task";
import { suggestCompanyLessonsTask } from "./suggest-company-lessons/task";
import { suggestProfileToolsTask } from "./suggest-profile-tools/task";
import { teachingChaptersTask } from "./teaching-chapters/task";
import { topicSkillNamesTask } from "./topic-skill-names/task";
import { transcribeMaterialTask } from "./transcribe-material/task";
import { transcribeSpeechTask } from "./transcribe-speech/task";
import { translateBrandPageTask } from "./translate-brand-page/task";
import { translateCompanyLessonTask } from "./translate-company-lesson/task";
import { translateCompanyWordsTask } from "./translate-company-words/task";
import { translateExamWordsTask } from "./translate-exam-words/task";
import { translateJobPostingTask } from "./translate-job-posting/task";
import { translateSchoolMessageTask } from "./translate-school-message/task";
import { understandGoalTask } from "./understand-goal/task";
import { unsafePromptTask } from "./unsafe-prompt/task";
import { uploadVisibilityTask } from "./upload-visibility/task";
import { wordIpaTask } from "./word-ipa/task";
import { workFieldTask } from "./work-field/task";
import { writeBrandCultureTask } from "./write-brand-culture/task";
import { writeClassQuestionsTask } from "./write-class-questions/task";
import { writeCompanyLessonTask } from "./write-company-lesson/task";
import { writeDrawnLessonTask } from "./write-drawn-lesson/task";
import { writeHeardLessonTask } from "./write-heard-lesson/task";
import { writeHeardQuestionsTask } from "./write-heard-questions/task";
import { writeItemSetTask } from "./write-item-set/task";
import { writeListeningSetTask } from "./write-listening-set/task";
import { writeOpeningPathTask } from "./write-opening-path/task";
import { writePracticeLineTask } from "./write-practice-line/task";
import { writePracticeSituationTask } from "./write-practice-situation/task";
import { writeReportCommentTask } from "./write-report-comment/task";
import { writeSchoolClassTask } from "./write-school-class/task";
import { writeTeamPathTask } from "./write-team-path/task";
import { writeToolLessonTask } from "./write-tool-lesson/task";
import { writeWritingPromptTask } from "./write-writing-prompt/task";
import { writeWritingTaskTask } from "./write-writing-task/task";
import { writingFeedbackTask } from "./writing-feedback/task";

export const TASK_GROUPS: readonly { name: string; tasks: readonly RegisteredTask[] }[] = [
  {
    name: "Schools",
    tasks: [
      planSchoolUnitTask,
      writeSchoolClassTask,
      writeClassQuestionsTask,
      reviewSchoolClassTask,
      writeWritingTaskTask,
      reviewWritingTaskTask,
      writeHeardLessonTask,
      writeHeardQuestionsTask,
      reviewHeardLessonTask,
      judgeTaughtPartsTask,
      readAsStudentTask,
      readStudentWritingTask,
      translateSchoolMessageTask,
      matchFileLessonsTask,
      matchSpokenAnswerTask,
    ],
  },
  {
    name: "Goals and plans",
    tasks: [
      understandGoalTask,
      ownMaterialTask,
      unsafePromptTask,
      brandPageKindTask,
      brandSiteKindTask,
      checkBrandAddressTask,
      describeBrandTask,
      draftLessonFromRecordingTask,
      suggestCompanyLessonsTask,
      writeCompanyLessonTask,
      groupBrandTicketsTask,
      matchListColumnsTask,
      nameTopicsTask,
      readSchoolQuestionTask,
      changeSchoolClassTask,
      findFileTopicsTask,
      findChangedLessonsTask,
      readDocumentPointsTask,
      placeDocumentPointsTask,
      findOnBrandSiteTask,
      pickCompanyPagesTask,
      rewriteLessonLineTask,
      studentDangerTask,
      writeReportCommentTask,
      writeBrandCultureTask,
      writeOpeningPathTask,
      writeTeamPathTask,
      readCertificatePhotoTask,
      readJobPostingTask,
      matchOpeningSkillsTask,
      translateJobPostingTask,
      changingFactsTask,
      goalSpecificityTask,
      goalOpeningTask,
      skillGraphTask,
      goalConnectionsTask,
      skillLevelsTask,
      coverageCheckTask,
      memberCoverageTask,
      topicSkillNamesTask,
      planEditIntentTask,
      workFieldTask,
    ],
  },
  {
    name: "Exams and sources",
    tasks: [
      researchPlanTask,
      sourceResearchPlanTask,
      readCvTask,
      readDataTableTask,
      findOfficialSourcesTask,
      findProductPagesTask,
      findRoleBrandTask,
      readProductPagesTask,
      compareReleaseLessonsTask,
      findExamDateTask,
      findExamDaysTask,
      findDataTableTask,
      findCourseWeightsTask,
      findSubjectQuestionsTask,
      findTargetCutoffTask,
      findTopicFrequencyTask,
      findBoardTopicFrequencyTask,
      findChoiceOptionsTask,
      findExamPayTask,
      findExamRolesTask,
      findNoticeDocumentsTask,
      extractExamBlueprintTask,
      extractQuestionFormatsTask,
      readSubjectTopicsTask,
      findWrittenTaskSubjectsTask,
      findDomainSharesTask,
      findPartNumbersTask,
      readWrittenGradingTask,
      checkCitedFactsTask,
      checkExamReadingTask,
      examIdentityDecisionTask,
      uploadVisibilityTask,
      transcribeMaterialTask,
      sourceChangeNoticeTask,
      translateCompanyLessonTask,
      translateCompanyWordsTask,
      translateBrandPageTask,
      translateExamWordsTask,
      citeMaterialTask,
      answerFromMaterialTask,
    ],
  },
  {
    name: "Courses and lessons",
    tasks: [
      courseOutlineTask,
      courseDetailsTask,
      teachingChaptersTask,
      lessonBriefTask,
      drawLessonTask,
      writeDrawnLessonTask,
      writeToolLessonTask,
      skillLessonOrderTask,
      lessonCoversTask,
      lessonSpecTask,
      pictureNeedTask,
      lessonWriterTask,
      nameDataTask,
      lessonLawsTask,
      pickLawArticlesTask,
      lessonMarksTask,
      lessonQualityCheckTask,
      lessonFixTask,
      exampleLinesTask,
      librarySearchTermsTask,
      libraryIdentityDecisionTask,
    ],
  },
  {
    name: "Pictures and icons",
    tasks: [
      imageInputSafetyRewriteTask,
      imageSceneTask,
      lessonDiagramTask,
      lessonMapTask,
      lessonMapCheckTask,
      lessonImageTask,
      imageCheckTask,
      imageChoiceTask,
      lessonPictureTask,
      iconMatchTask,
      lessonIconTask,
      mindMapRequestTask,
      mindMapStructureTask,
      mindMapTopicTask,
      mindMapImageTask,
      mindMapCheckTask,
      courseIconTask,
    ],
  },
  {
    name: "Questions and grading",
    tasks: [
      generateItemsTask,
      generateMockItemsTask,
      checkPagePictureTask,
      checkPageWordsTask,
      checkRecallOverlapTask,
      placementItemsTask,
      statuteDrillsTask,
      solveItemsTask,
      writeListeningSetTask,
      writeItemSetTask,
      writeWritingPromptTask,
      pastQuestionsTask,
      gradeTypedAnswerTask,
      sketchFeedbackTask,
      writingFeedbackTask,
      gradeReplyTask,
      changesLineTask,
      gradeEssayTask,
      explainWrongAnswerTask,
      activityHintTask,
      mistakeCauseTask,
    ],
  },
  {
    name: "Tutor and explanations",
    tasks: [
      lessonQuestionTask,
      drawFigureTask,
      checkScreenFigureTask,
      quickExplanationTask,
      questionGeneralityTask,
      goalTutorTask,
      goalTutorSearchTask,
      goalTutorSearchWordsTask,
      goalTutorNewGoalTask,
    ],
  },
  {
    name: "Memory",
    tasks: [
      memoryExtractionTask,
      memoryGateTask,
      memoryReconcileTask,
      memoryRelevanceTask,
      suggestProfileToolsTask,
      backgroundPlacementTask,
      practitionerAudienceTask,
    ],
  },
  {
    name: "Languages",
    tasks: [
      languageLessonTask,
      languageLessonCheckTask,
      languageLessonFixTask,
      languageLessonActivitiesTask,
      languageLessonTipTask,
      languageSentenceOrdersTask,
      checkSentenceOrdersTask,
      alphabetLessonTask,
      alphabetLessonFixTask,
      levelTestBankTask,
      levelTestConfirmationsTask,
      checkLevelTestQuestionsTask,
      mistakePatternTask,
    ],
  },
  {
    name: "Speech and calls",
    tasks: [
      explainSpokenAnswerTask,
      transcribeSpeechTask,
      assessPronunciationTask,
      languageAudioTask,
      wordIpaTask,
      checkWordPronunciationTask,
      checkClipEndingTask,
      checkClipReadingTask,
      matchClipReadingTask,
      romanizeSpeechTask,
      conversationScenarioTask,
      speakingMockScenarioTask,
      examSpeakingCardTask,
      conversationFeedbackTask,
      callGoodbyeTask,
      liveConversationTask,
      speakingScoreTask,
    ],
  },
  {
    name: "Practice at work",
    tasks: [
      markPracticeLineTask,
      writePracticeLineTask,
      practiceChatTask,
      reviewPracticeTask,
      writePracticeSituationTask,
    ],
  },
];

export const TASKS: readonly RegisteredTask[] = TASK_GROUPS.flatMap((group) => group.tasks);

export const RUNS_PER_TEST_CASE = 1;

export function getTaskById(taskId: string): RegisteredTask | null {
  return TASKS.find((t) => t.id === taskId) ?? null;
}
