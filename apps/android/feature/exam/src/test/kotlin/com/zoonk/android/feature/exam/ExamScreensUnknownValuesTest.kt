package com.zoonk.android.feature.exam

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.essay.WritingLineCount
import com.zoonk.android.feature.essay.essay
import com.zoonk.android.feature.essay.writingCount
import com.zoonk.android.feature.essay.writingFacts
import com.zoonk.android.feature.mock.MockSummaryRow
import com.zoonk.android.feature.mock.mockEntryRoute
import com.zoonk.android.feature.mock.result.AnswersReview
import com.zoonk.android.feature.mock.result.ScoreDetails
import com.zoonk.android.feature.mock.result.SpeakingEstimate
import com.zoonk.android.feature.mock.result.WrittenRowItem
import com.zoonk.android.feature.mock.result.finishedMock
import com.zoonk.android.feature.mock.result.rememberReviewPlace
import com.zoonk.android.feature.mock.result.result
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.Facts
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.ExamMap
import com.zoonk.api.models.ExamMockProgress
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockLeftOut
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.MockResult
import com.zoonk.api.models.NetCalibration
import com.zoonk.api.models.SpeakingSection
import com.zoonk.api.models.WritingLengthOutput
import com.zoonk.api.models.WrittenPartPoints
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** An exam's page and a mock's result with values newer than the build: never another value's words, and never a guessed grade. */
@RunWith(AndroidJUnit4::class)
class ExamScreensUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun howOftenAnExamAsksSomethingIsSaidOnlyWhenItIsALot() {
        val shown = ShownWords(compose)
        val often = appString(R.string.goalcontent_asked_a_lot)
        val high = knownValue<ExamMap>("ExamMap.subjects.frequency")
        val new = unknownValue<ExamMap>("ExamMap.subjects.frequency")

        val words = shown.of { ExamMapSection(high.copy(subjects = high.subjects + new.subjects)) }
        assertEquals(1, words.count { often in it })
        assertFalse(shown.of { ExamMapSection(unknownValue("ExamMap.subjects.topics.frequency")) }.any { often in it })
    }

    @Test
    fun anItemThisBuildDoesNotKnowIsNotOnTheExamDaysChecklist() {
        val exam = unknownValue<ExamView>("ExamView.checklist")

        assertEquals(listOf(ExamMoment.Checklist.UNKNOWN_DEFAULT_OPEN_API), exam.dayChecklist)
        assertTrue(ShownWords(compose).isEmpty { ExamChecklist(exam.dayChecklist, tools = emptyList()) })
    }

    @Test
    fun anAnswersLengthInAUnitThisBuildDoesNotKnowIsLeftOut() {
        val shown = ShownWords(compose)
        val writing = essay().writing

        fun page(length: WritingLengthOutput?) =
            shown.of {
                val prompt = writing.copy(answerLength = length)
                Facts(writingFacts(prompt, pacing = null))
                WritingLineCount(writingCount("Two words", prompt))
            }

        val none = page(length = null)
        assertEquals(none, page(length = unknownValue("WritingLengthOutput.unit")))
        assertFalse(none == page(length = writing.answerLength))
    }

    @Test
    fun whyAMockWasTakenChangesNothingShown() {
        val shown = ShownWords(compose)

        fun page(exam: ExamView) = shown.of { MockColumnsSection(exam, rememberAppNavigator()) }
        val exam = knownValue<ExamView>("ExamView.runningMocks.purpose")
        assertEquals(page(exam), page(unknownValue("ExamView.runningMocks.purpose")))

        val withProgress = { progress: ExamMockProgress -> exam.copy(progress = progress) }
        assertEquals(
            page(withProgress(knownValue("ExamMockProgress.mocks.purpose"))),
            page(withProgress(unknownValue("ExamMockProgress.mocks.purpose"))),
        )

        fun row(mock: ExamMockSummary) = shown.of { MockSummaryRow(mock, onOpen = null) }
        assertEquals(row(knownValue("ExamMockSummary.purpose")), row(unknownValue("ExamMockSummary.purpose")))

        assertEquals(
            mockEntryRoute(knownValue<MockOptions>("MockOptions.running.purpose")),
            mockEntryRoute(unknownValue<MockOptions>("MockOptions.running.purpose")),
        )
    }

    @Test
    fun aMocksResultKeepsItsNumbersAndLeavesOutWhatThisBuildCannotName() {
        val shown = ShownWords(compose)
        val view = finishedMock(result = result(extra = """"blank":2"""))
        val result = view.result!!

        fun details(
            exam: MockExam = view,
            score: MockResult = result,
        ) = shown.of { ScoreDetails(exam, score) }

        val plain = details()
        assertEquals(plain, details(exam = view.copy(purpose = unknownValue<MockExam>("MockExam.purpose").purpose)))
        assertEquals(plain, details(exam = view.copy(mistakes = unknownValue<MockExam>("MockExam.mistakes.cause").mistakes)))
        assertEquals(plain, details(score = result.copy(scoring = unknownValue<MockResult>("MockResult.scoring").scoring)))

        val oral = unknownValue<MockLeftOut>("MockLeftOut.part").copy(name = "Oral exam")
        assertFalse(details(exam = view.copy(leftOut = listOf(oral))).any { "Oral exam" in it })
        assertTrue(details(exam = view.copy(leftOut = listOf(oral.copy(part = MockLeftOut.Part.LISTENING)))).any { "Oral exam" in it })

        val calibration = knownValue<NetCalibration>("NetCalibration.advice").let { it.copy(unsure = it.unsure.copy(answered = 2)) }

        fun advised(advice: NetCalibration.Advice?) = details(score = result.copy(calibration = calibration.copy(advice = advice)))
        val unadvised = advised(null)
        assertEquals(unadvised, advised(unknownValue<NetCalibration>("NetCalibration.advice").advice))
        assertFalse(unadvised == advised(NetCalibration.Advice.KEEP_ANSWERING))
    }

    @Test
    fun anAnswerInANewFormatIsReviewedAsText() {
        val app =
            com.zoonk.android.app.AppContainer
                .preview(compose.activity)
        val field = unknownValue<MockExam>("MockExam.review.format")
        val entry = field.review.single().copy(learnerAnswer = "true", correctAnswer = "false")

        val words =
            ShownWords(compose).of {
                val open = listOf(entry.itemId.toString())
                AnswersReview(field.copy(review = listOf(entry)), app, rememberReviewPlace(), open, onToggle = {}, tab = null, onTab = {})
            }

        assertTrue(words.any { "true" in it } || words.any { "false" in it })
    }

    @Test
    fun aWrittenPartWithANewStandingShowsItsPointsAndNoVerdict() {
        val shown = ShownWords(compose)

        fun row(part: WrittenPartPoints) = shown.of { WrittenRowItem(part) }
        val none = knownValue<WrittenPartPoints>("WrittenPartPoints.standing").copy(standing = null)

        assertEquals(row(none), row(unknownValue("WrittenPartPoints.standing")))
    }

    @Test
    fun aSpeakingPapersEstimateShowsAlikeWhateverItsLevelAndTasks() {
        val shown = ShownWords(compose)

        fun words(paper: SpeakingSection) = shown.of { SpeakingEstimate(paper, onSeeFeedback = {}) }

        assertEquals(words(knownValue("SpeakingSection.level")), words(unknownValue("SpeakingSection.level")))
        val tasks = words(knownValue("SpeakingSection.tasks.mode"))
        assertEquals(tasks, words(unknownValue("SpeakingSection.tasks.mode")))
        assertEquals(tasks, words(unknownValue("SpeakingSection.tasks.role")))
        assertEquals(tasks, words(unknownValue("SpeakingSection.tasks.stimulus")))
    }
}
