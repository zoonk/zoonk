package com.zoonk.android.feature.mock.result

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import coil3.ImageLoader
import coil3.asImage
import coil3.decode.DataSource
import coil3.intercept.Interceptor
import coil3.request.SuccessResult
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.feature.mock.runner.FakeMockRunApi
import com.zoonk.android.feature.mock.runner.ITEM_TWO
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.mock.runner.MockScreen
import com.zoonk.android.feature.mock.runner.RUN_BLOCK
import com.zoonk.android.feature.mock.runner.runningMock
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MockExam
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Review screenshots of a mock's result, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MockResultScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val shots = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", shots.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneScore() {
        show(enem())
        capture("result-phone-1-score")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePlan() {
        show(enem())
        capture("result-phone-3-plan", continues = 2)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePlanMoved() {
        show(enem(moved = true))
        capture("result-phone-3-plan-moved", continues = 2)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePlanMovedOnly() {
        show(enem(moved = true, preparation = false))
        capture("result-phone-3-plan-moved-only", continues = 2)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedPlanMoved() {
        show(enem(moved = true))
        capture("result-expanded-plan-moved")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNothingLeftToPractice() {
        show(enem(practiceAvailable = false))
        capture("result-phone-1-nothing-left")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneNothingLeftToPracticeDark() {
        show(enem(practiceAvailable = false), dark = true)
        capture("result-phone-1-nothing-left-dark")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSettlingScore() {
        show(settling())
        capture("result-phone-settling-1-score")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSettlingPlan() {
        show(settling())
        capture("result-phone-settling-3-plan", continues = 2)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneSettlingPlanDark() {
        show(settling(), dark = true)
        capture("result-phone-settling-3-plan-dark", continues = 2)
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneSettlingPlanAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show(settling())
        capture("result-phone-settling-3-plan-font200", continues = 2)
    }

    /** Continue pressed on a last step with no offer before what the mock earned is recorded. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSettlingContinue() {
        show(settling(adapt = false))
        capture("result-phone-settling-4-continue", continues = 3)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePlanUnchanged() {
        show(enem(unchanged = true))
        capture("result-phone-3-plan-unchanged", continues = 2)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedSettling() {
        show(settling())
        capture("result-expanded-settling")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedUnchanged() {
        show(enem(unchanged = true))
        capture("result-expanded-unchanged")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookSettling() {
        show(settling())
        compose.unfoldBook(folds)
        capture("result-book-settling")
    }

    /** Opens every question to review, each row in place. */
    private fun openQuestions() {
        val rows =
            compose.onAllNodes(
                SemanticsMatcher("a question to review") { node ->
                    val state = node.config.getOrNull(SemanticsProperties.StateDescription).orEmpty()
                    OUTCOME_WORDS.any { state.startsWith(appString(it)) }
                },
            )
        repeat(rows.fetchSemanticsNodes().size) { rows[it].tapForRender() }
        compose.waitForIdle()
    }

    /** On a phone the answers are the step after the score; where the aside fits, they're under it. */
    private fun answersStep() {
        if (compose.activity.resources.configuration.screenWidthDp < 840) {
            compose.onNodeWithText(appString(R.string.steps_continue)).tapForRender()
            compose.waitForIdle()
        }
    }

    private fun reviewMath(
        name: String,
        dark: Boolean = false,
    ) {
        show(finishedMock(extra = """"review":$MATH_REVIEW"""), dark = dark)
        answersStep()
        openQuestions()
        capture(name)
    }

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun phoneReviewMath() = reviewMath("result-math-phone")

    @Test
    @Config(qualifiers = "w411dp-h2600dp-night-xxhdpi")
    fun phoneReviewMathDark() = reviewMath("result-math-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w360dp-h2800dp-xxhdpi")
    fun narrowReviewMath() = reviewMath("result-math-narrow")

    @Test
    @Config(qualifiers = "w1280dp-h2400dp-night-xhdpi")
    fun tabletReviewMathDark() = reviewMath("result-math-tablet-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneReview() {
        show(enem())
        capture("result-phone-2-answers", continues = 1)
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun phoneReviewOpen() {
        show(enem())
        answersStep()
        openQuestions()
        capture("result-phone-2-answers-open")
    }

    /** A Certo/Errado paper: every outcome, some marked not sure, the key worded by the exam's labels. */
    private fun certoErrado(
        name: String,
        dark: Boolean = false,
        unsureTab: Boolean = false,
        open: Boolean = false,
    ) {
        show(cgu(), dark = dark)
        answersStep()
        if (unsureTab) compose.onNodeWithContentDescription(appString(R.string.mock_not_sure)).tapForRender()
        if (open) repeat(2) { compose.onAllNodes(hasStateDescriptionStarting(appString(R.string.mock_result_wrong)))[it].tapForRender() }
        capture(name)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAnswers() = certoErrado("answers-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneAnswersDark() = certoErrado("answers-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phoneAnswersUnsure() = certoErrado("answers-phone-unsure", unsureTab = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phoneAnswersUnsureDark() = certoErrado("answers-phone-unsure-dark", dark = true, unsureTab = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun phoneAnswersOpen() = certoErrado("answers-phone-open", open = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-night-xxhdpi")
    fun phoneAnswersOpenDark() = certoErrado("answers-phone-open-dark", dark = true, open = true)

    @Test
    @Config(qualifiers = "w360dp-h891dp-xhdpi")
    fun phoneAnswersAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        certoErrado("answers-phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedAnswers() = certoErrado("answers-expanded")

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedAnswersUnsureDark() = certoErrado("answers-expanded-unsure-dark", dark = true, unsureTab = true)

    /** A paper of two sections, its rows under each one's name. */
    @Test
    @Config(qualifiers = "w411dp-h1100dp-xxhdpi")
    fun phoneAnswersBySection() {
        show(cgu(sections = true))
        answersStep()
        compose.onNodeWithContentDescription(appString(R.string.mock_result_right)).tapForRender()
        capture("answers-phone-sections")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookAnswers() {
        show(cgu())
        compose.unfoldBook(folds)
        capture("answers-book")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneScoreRulesInDetails() {
        show(enem())
        captureDetails("result-details-score-rules")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneScoreRulesInDetailsDark() {
        show(enem(), dark = true)
        capture("result-phone-1-score-dark")
        captureDetails("result-details-score-rules-dark")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneExportOnly() {
        show(finishedMock(result = result(extra = """"areas":[],"topics":[]""")))
        captureDetails("result-details-export")
    }

    /** Wrong, wrong and not sure, right and not sure, blank and not sure: every row opened. */
    private fun reviewUnsure(
        name: String,
        dark: Boolean = false,
    ) {
        show(finishedMock(extra = """"review":$UNSURE_REVIEW"""), dark = dark)
        answersStep()
        compose.onNodeWithContentDescription(appString(R.string.mock_not_sure)).tapForRender()
        compose.waitForIdle()
        openQuestions()
        capture(name)
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun phoneReviewUnsure() = reviewUnsure("result-review-unsure-phone")

    @Test
    @Config(qualifiers = "w1280dp-h2400dp-land-night-xhdpi")
    fun wideReviewUnsureDark() = reviewUnsure("result-review-unsure-wide-dark", dark = true)

    @Test
    @Config(qualifiers = "w360dp-h2400dp-night-xxhdpi")
    fun smallPhoneReviewUnsureDark() = reviewUnsure("result-review-unsure-small-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h4000dp-xhdpi")
    fun phoneReviewUnsureAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        reviewUnsure("result-review-unsure-font200")
    }

    /** The details sheet with how the answers the learner wasn't sure of went. */
    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneDetailsUnsure() {
        show(cebraspe())
        compose.onNodeWithText(appString(R.string.mock_result_details)).tapForRender()
        compose.waitForIdle()
        write(
            "result-details-unsure",
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap(),
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNet() {
        show(cebraspe())
        capture("result-phone-net")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phonePoints() {
        show(finishedMock(result = result(scoring = "net", extra = "$NET,$FULL_POINTS"), extra = POINTS_NOTES))
        capture("result-phone-points")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-night-xxhdpi")
    fun phonePointsDark() {
        show(finishedMock(result = result(scoring = "net", extra = "$NET,$FULL_POINTS"), extra = POINTS_NOTES), dark = true)
        capture("result-phone-points-dark")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneWrittenMet() {
        writtenDetails("met", """{"low":58,"high":64}""", "result-details-written-met")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneWrittenBelow() {
        writtenDetails("below", """{"low":38,"high":44}""", "result-details-written-below")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneWrittenOverlaps() {
        writtenDetails("overlaps", """{"low":47,"high":55}""", "result-details-written-overlaps")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneWrittenUnmeasured() {
        writtenDetails("unmeasured", """{"low":58,"high":64}""", "result-details-written-unmeasured")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneWrittenNoEstimate() {
        writtenDetails("unmeasured", """null""", "result-details-written-no-estimate")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneHalfPoints() {
        show(finishedMock(result = result(extra = HALF_POINTS), extra = "$HALF_SHAPE,$POINTS_NOTES"))
        capture("result-phone-points-half")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneRawPoints() {
        show(finishedMock(result = result(extra = RAW_POINTS), extra = RAW_POINTS_NOTES))
        capture("result-phone-raw-points")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDarkMoreContrast() {
        show(enem(), dark = true, moreContrast = true)
        capture("result-phone-dark-more-contrast")
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show(enem())
        capture("result-phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneLastStepAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show(enem())
        capture("result-phone-font200-last", continues = 2)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expanded() {
        show(enem())
        capture("result-expanded")
    }

    /** A mock whose goal was deleted has no plan, so no aside of its own: the questions to review take the page after the fold. */
    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBookWithoutAside() {
        show(finishedMock(extra = """"goalId":null,"review":[$MISSED,$STATEMENT]"""))
        compose.unfoldBook(folds)
        capture("result-open-book-without-aside")
    }

    /** Nothing to review: the areas and what the mock showed stay with the score before the fold, the notes after it. */
    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBookPerfect() {
        show(finishedMock(result = result(extra = """"correct":3,"blank":0"""), extra = """"review":[]"""))
        compose.unfoldBook(folds)
        capture("result-open-book-perfect")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBookWithAside() {
        show(enem())
        compose.unfoldBook(folds)
        capture("result-open-book-with-aside")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun essaysGrading() {
        show(
            runningMock(current = "null"),
            afterFinish = essaysOnly(pendingEssay(grading = true)),
        )
        compose.onNodeWithText(appString(R.string.mock_see_result)).tapForRender()
        capture("result-essay-grading")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun essayGraded() {
        show(essaysOnly(gradedEssay()))
        capture("result-essay-graded")
    }

    /** An essay the learner marked not sure, graded and still waiting for its grade. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun essayGradedUnsure() {
        show(essaysOnly(gradedEssay(unsure = true)))
        capture("result-essay-graded-unsure")
    }

    @Test
    @Config(qualifiers = "w360dp-h740dp-night-xxhdpi")
    fun essayGradedUnsureSmallDark() {
        show(essaysOnly(gradedEssay(unsure = true)), dark = true)
        capture("result-essay-graded-unsure-small-dark")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun essayPendingUnsureAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show(essaysOnly(pendingEssay(unsure = true)))
        capture("result-essay-pending-unsure-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun essayNextStep() {
        show(essaysOnly(gradedEssay()))
        capture("result-essay-next-step", continues = 1)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun speakingEstimate() {
        show(finishedMock(result = result(extra = """"total":0,"correct":0,"areas":[],"topics":[]"""), extra = """"speaking":$SPEAKING"""))
        capture("result-speaking")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookEssayGraded() {
        show(essaysOnly(gradedEssay()))
        compose.unfoldBook(folds)
        capture("result-book-essay-graded")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookEssayNextStep() {
        show(essaysOnly(gradedEssay()))
        compose.unfoldBook(folds)
        capture("result-book-essay-next-step", continues = 1)
    }

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyEssayGraded() {
        show(essaysOnly(gradedEssay()))
        compose.unfoldBook(folds)
        capture("result-galaxy-essay-graded")
    }

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyEssayNextStep() {
        show(essaysOnly(gradedEssay()))
        compose.unfoldBook(folds)
        capture("result-galaxy-essay-next-step", continues = 1)
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookEssayUngraded() {
        show(essaysOnly(pendingEssay()))
        compose.unfoldBook(folds)
        capture("result-book-essay-ungraded")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookSpeaking() {
        show(speakingOnly())
        compose.unfoldBook(folds)
        capture("result-book-speaking")
    }

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxySpeaking() {
        show(speakingOnly())
        compose.unfoldBook(folds)
        capture("result-galaxy-speaking")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookEssayGradedDarkMoreContrast() {
        show(essaysOnly(gradedEssay()), dark = true, moreContrast = true)
        compose.unfoldBook(folds)
        capture("result-book-essay-graded-dark-more-contrast")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookEssayGradedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show(essaysOnly(gradedEssay()))
        compose.unfoldBook(folds)
        capture("result-book-essay-graded-font200")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookEssayGradedRightToLeft() {
        show(essaysOnly(gradedEssay()), layoutDirection = LayoutDirection.Rtl)
        compose.unfoldBook(folds)
        capture("result-book-essay-graded-rtl")
    }

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumEssayGraded() {
        show(essaysOnly(gradedEssay()))
        capture("result-medium-essay-graded")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedEssayGraded() {
        show(essaysOnly(gradedEssay()))
        capture("result-expanded-essay-graded")
    }

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumSpeaking() {
        show(speakingOnly())
        capture("result-medium-speaking")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedSpeaking() {
        show(speakingOnly())
        capture("result-expanded-speaking")
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookWithAsideRightToLeft() {
        show(enem(), layoutDirection = LayoutDirection.Rtl)
        compose.unfoldBook(folds)
        capture("result-open-book-with-aside-rtl")
    }

    private fun speakingOnly() =
        finishedMock(result = result(extra = """"total":0,"correct":0,"areas":[],"topics":[]"""), extra = """"speaking":$SPEAKING""")

    /** [enem] as the hand-in answers: the score and the plan offer are final, what it earned is still being recorded. */
    private fun settling(adapt: Boolean = true) =
        finishedMock(
            result =
                result(
                    scoring = "irt",
                    extra = """$IRT,"blank":1,"coherence":{"easyWrong":2,"hardRight":1,"isCoherent":false}""",
                ),
            extra =
                """"settling":true,"review":[$MISSED,$BLANK_STATEMENT],${if (adapt) SKIP_OFFER else ""}
                "scoreNotes":{"counts":"rightAnswers","noticeScoring":null,"relative":false,"scale":{"max":1000,"min":0,"name":"ENEM","passScore":null,"score":null}}""",
        )

    private fun enem(
        moved: Boolean = false,
        preparation: Boolean = true,
        practiceAvailable: Boolean = true,
        unchanged: Boolean = false,
    ) = finishedMock(
        result =
            result(
                scoring = "irt",
                extra =
                    """$IRT,"blank":1,"coherence":{"easyWrong":2,"hardRight":1,"isCoherent":false}""" +
                        ""","preparation":{"after":${if (unchanged) 0.41 else 0.48},"before":0.41}""".takeIf { preparation }.orEmpty() +
                        ""","movedTopics":["Percentages","Ratios and proportions","Probability"]""".takeIf { moved }.orEmpty(),
            ),
        extra =
            """"mockId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a09","practiceAvailable":$practiceAvailable,""" +
                """"examName":"ENEM","review":[$MISSED,$BLANK_STATEMENT],"adapt":{"skip":{"lessons":2,"topics":["Addition","Fractions"]}},
                "scoreNotes":{"counts":"rightAnswers","noticeScoring":null,"relative":false,"scale":{"max":1000,"min":0,"name":"ENEM","passScore":null,"score":null}}""",
    )

    /** A CGU sitting on Cebraspe's Certo/Errado: wrong, blank and right answers, a third of them marked not sure. */
    private fun cgu(sections: Boolean = false): MockExam {
        val outcomes = listOf("wrong", "right", "blank", "wrong", "right", "right", "wrong", "blank", "right", "wrong", "right", "right")
        val questions =
            listOf(
                "A Lei de Acesso à Informação aplica-se apenas aos órgãos do Poder Executivo federal.",
                "O controle interno deve apoiar o controle externo no exercício de sua missão institucional.",
                "A transparência passiva corresponde à divulgação de informações por iniciativa da própria administração.",
                "O sigilo bancário pode ser oposto à CGU em qualquer hipótese de auditoria.",
                "A improbidade administrativa exige dolo para a sua configuração, conforme a redação atual da lei.",
                "Os princípios da administração pública incluem legalidade, impessoalidade, moralidade, publicidade e eficiência.",
                "O acordo de leniência extingue integralmente a responsabilidade da pessoa jurídica.",
                "A auditoria operacional avalia a economicidade, a eficiência e a eficácia da gestão.",
                "O orçamento público brasileiro segue o princípio da anualidade.",
                "A Controladoria-Geral da União integra o Poder Legislativo.",
                "Os restos a pagar processados correspondem a despesas liquidadas e não pagas.",
                "A ouvidoria recebe denúncias, reclamações, sugestões e elogios dos cidadãos.",
            )
        val entries =
            outcomes.mapIndexed { index, outcome ->
                val key = if (index % 3 == 0) "false" else "true"
                val learner =
                    when (outcome) {
                        "blank" -> "null"
                        "right" -> "\"$key\""
                        else -> "\"${if (key == "true") "false" else "true"}\""
                    }
                """{"area":"${if (index < 6) "Controle" else "Administração Pública"}","citation":null,"context":null,"correctAnswer":"$key",
                "explanation":"Explicação da questão ${index + 1}.","format":"trueFalse","itemId":"00000000-0000-4000-8000-0000000001${"%02d".format(
                    index,
                )}",
                "learnerAnswer":$learner,"number":${index * 7 + 4},"options":null,"outcome":"$outcome","question":"${questions[index]}",
                "image":${if (index == 3) PICTURE else "null"},"visual":${if (index == 0) CHART else "null"},
                "seconds":40,"set":null,"topic":"Tópico ${index + 1}","total":120,"section":${if (sections) index / 6 else 0},"unsure":${index % 3 != 1}}"""
            }
        val papers =
            listOf("Conhecimentos Básicos", "Conhecimentos Específicos").mapIndexed { index, name ->
                """{"breakAfterMinutes":null,"colorKey":"math","essays":0,"index":$index,"minutes":30,"name":"$name","navigation":null,
                "questions":6,"status":"done","tools":null}"""
            }
        return finishedMock(
            result =
                result(
                    scoring = "net",
                    extra = """"net":{"blank":2,"max":120,"net":3,"partial":0,"penalty":1,"right":6,"wrong":4},"previous":null""",
                ),
            extra = """"examName":"CGU","scoring":"net","trueFalseLabels":"rightWrong","review":[${entries.joinToString(",")}]
                ${if (sections) ""","sections":[${papers.joinToString(",")}]""" else ""}""",
        )
    }

    private fun hasStateDescriptionStarting(prefix: String) =
        SemanticsMatcher("a row that went $prefix") {
            it.config.getOrNull(SemanticsProperties.StateDescription)?.startsWith(prefix) == true
        }

    private fun cebraspe() =
        finishedMock(
            result =
                result(
                    scoring = "net",
                    extra =
                        """$NET,"calibration":{"advice":"blankUnsure","blankingGain":2.5,
                        "sure":{"answered":80,"right":60},"unsure":{"answered":20,"right":8}}""",
                ),
            extra =
                """"examName":"Cebraspe","scoring":"net","trueFalseLabels":"rightWrong","review":[$STATEMENT],
                "passMarks":{"language":"en","texts":["A score below 10 points eliminates the candidate."]}""",
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneConvertedPoints() {
        show(finishedMock(result = result(extra = COMBINED_POINTS), extra = CONVERTED_NOTES))
        capture("result-converted")
        captureDetails("result-details-converted")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWrittenPending() {
        val pending = COMBINED_POINTS.replace(""""range":{"low":8,"high":12}""", """"range":null,"pending":true""")
        show(finishedMock(result = result(extra = pending), extra = RAW_POINTS_NOTES))
        capture("result-pending")
    }

    private fun writtenDetails(
        standing: String,
        range: String,
        name: String,
    ) {
        show(finishedMock(result = result(extra = writtenPoints(standing, range)), extra = POINTS_NOTES))
        capture(name.replace("details-", ""))
        captureDetails(name)
    }

    private fun captureDetails(name: String) {
        compose.onNodeWithText(appString(R.string.mock_result_details)).tapForRender()
        compose.waitForIdle()
        write(
            name,
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap(),
        )
    }

    private fun essaysOnly(vararg essays: String) =
        finishedMock(
            result = result(extra = """"total":0,"correct":0,"areas":[],"topics":[],"preparation":{"before":0.41,"after":0.48}"""),
            extra = """"essays":[${essays.joinToString(",")}]""",
        )

    private fun show(
        mock: MockExam,
        afterFinish: MockExam? = null,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
    ): FakeMockRunApi {
        val api = FakeMockRunApi(mock).also { it.afterFinish = afterFinish }
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        compose.waitUntil(5000) { app.sessions.state.value is SessionState.SignedIn }
        app.learnerSummary.summary.replace(learnerSummary(kind = "exam").copy(nextChangeAt = System.currentTimeMillis() + 3_600_000))
        compose.setContent {
            val scope = remember { CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate) }
            val store =
                remember {
                    MockRunStore(
                        api,
                        AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope),
                        DraftStore(folder.root, scope),
                    ) {
                        "UTC"
                    }
                }
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                val pictures = remember { questionPictures() }
                CompositionLocalProvider(LocalLayoutDirection provides layoutDirection, LocalPrivatePictures provides pictures) {
                    Surface { MockScreen(AppRoute.Mock(RUN_BLOCK), app, rememberAppNavigator(), store) }
                }
            }
        }
        compose.waitForIdle()
        return api
    }

    /** Answers every picture with one drawn here, so it loads without the network. */
    private fun questionPictures(): PrivatePictures {
        val image = Bitmap.createBitmap(640, 400, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(image)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG)
        canvas.drawColor(Color.rgb(248, 250, 252))
        ink.color = Color.rgb(30, 41, 59)
        ink.textSize = 36f
        ink.textAlign = Paint.Align.CENTER
        listOf("Planejar", "Executar", "Avaliar").forEachIndexed { index, step -> canvas.drawText(step, 120f + index * 200f, 212f, ink) }
        ink.style = Paint.Style.STROKE
        ink.strokeWidth = 4f
        repeat(3) { canvas.drawRoundRect(30f + it * 200f, 150f, 210f + it * 200f, 250f, 16f, 16f, ink) }
        val loader =
            ImageLoader
                .Builder(compose.activity)
                .components {
                    add(Interceptor { SuccessResult(image.asImage(), it.request, DataSource.MEMORY) })
                }.build()
        return PrivatePictures(PrivateImages("https://api.zoonk.test/v1/".toHttpUrl(), loader), session = null)
    }

    private fun capture(
        name: String,
        continues: Int = 0,
    ) {
        repeat(continues) {
            compose.onNodeWithText(appString(R.string.steps_continue)).tapForRender()
            compose.waitForIdle()
        }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(shots, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        val OUTCOME_WORDS =
            listOf(R.string.mock_result_wrong, R.string.mock_result_right, R.string.mock_result_blank, R.string.mock_result_partly_right)
        const val BOOK = "w852dp-h883dp-xhdpi"

        const val CHART =
            """{"kind":"chart","chart":"bar","axisStart":null,"title":"Pedidos de acesso à informação, por poder","categoryLabel":"Poder",
            "valueLabel":"Pedidos","unit":null,"categories":["Executivo","Legislativo","Judiciário"],
            "series":[{"name":"Pedidos","values":[420,260,180]}],"source":null}"""
        const val PICTURE =
            """{"alt":"As etapas da auditoria: planejar, executar e avaliar","height":400,"url":"https://cdn.zoonk.test/audit.webp","width":640}"""
        const val SKIP_OFFER = """"adapt":{"skip":{"lessons":2,"topics":["Addition","Fractions"]}},"""
        const val GALAXY = "w707dp-h823dp-xhdpi"
        const val MEDIUM = "w700dp-h840dp-xhdpi"

        /** Math, a long formula, a number, a typed name and a true/false answer, as #2770 draws them. */
        const val MATH_REVIEW =
            """[{"area":"Mathematics","citation":null,"context":null,"correctAnswer":"${'$'}x = 2${'$'} e ${'$'}x = 3${'$'}","explanation":"Fatorando, ${'$'}(x - 2)(x - 3) = 0${'$'}.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000e1","learnerAnswer":"${'$'}x = 1${'$'} e ${'$'}x = 6${'$'}","number":1,"outcome":"wrong",
            "question":"Quais são as raízes de ${'$'}x^2 - 5x + 6 = 0${'$'}?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false},
            {"area":"Mathematics","citation":null,"context":null,"correctAnswer":"${'$'}x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\text{, com } a \\neq 0 \\text{ e } \\Delta = b^2 - 4ac \\geq 0${'$'}","explanation":"É a fórmula de Bhaskara.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000e2","learnerAnswer":"${'$'}x = \\frac{b \\pm \\sqrt{b^2 + 4ac}}{2a}${'$'}","number":2,"outcome":"wrong",
            "question":"Qual expressão dá as raízes de ${'$'}ax^2 + bx + c = 0${'$'}?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false},
            {"area":"Mathematics","citation":null,"context":null,"correctAnswer":"60","explanation":"${'$'}\\frac{3}{4} \\times 80 = 60${'$'}.",
            "format":"numeric","itemId":"00000000-0000-4000-8000-0000000000e3","learnerAnswer":"45","number":3,"outcome":"wrong",
            "question":"Quanto é ${'$'}\\frac{3}{4}${'$'} de ${'$'}80${'$'}?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false},
            {"area":"Mathematics","citation":null,"context":null,"correctAnswer":"__init__","explanation":"O nome tem dois sublinhados de cada lado.",
            "format":"typed","itemId":"00000000-0000-4000-8000-0000000000e4","learnerAnswer":"init","number":4,"outcome":"wrong",
            "question":"Que método inicia um objeto em Python?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false},
            {"area":"Mathematics","citation":null,"context":null,"correctAnswer":"false","explanation":"${'$'}25\\%${'$'} de ${'$'}80${'$'} é ${'$'}20${'$'}.",
            "format":"trueFalse","itemId":"00000000-0000-4000-8000-0000000000e5","learnerAnswer":"true","number":5,"outcome":"wrong",
            "question":"${'$'}25\\%${'$'} de ${'$'}80${'$'} é ${'$'}25${'$'}.","options":null,"seconds":0,"set":null,"topic":null,"unsure":false}]"""

        const val UNSURE_REVIEW =
            """[{"area":"Chemistry","citation":null,"context":null,"correctAnswer":"Covalent","explanation":"They share electrons.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000f3","learnerAnswer":"Ionic","number":3,"outcome":"wrong",
            "question":"Which type of chemical bond holds each hydrogen atom to the oxygen atom in a single water molecule?","options":null,"seconds":0,"set":null,"topic":null,"unsure":false},
            {"area":"Chemistry","citation":null,"context":null,"correctAnswer":"7","explanation":"Pure water is neutral.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000f7","learnerAnswer":"5","number":7,"outcome":"wrong",
            "question":"What is the pH of pure water at 25 °C?","options":null,"seconds":0,"set":null,"topic":null,"unsure":true},
            {"area":"Biology","citation":null,"context":null,"correctAnswer":"Mitochondria","explanation":"They make most of the cell's ATP.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000fc","learnerAnswer":"Mitochondria","number":12,"outcome":"right",
            "question":"Which organelle makes most of a cell's energy?","options":null,"seconds":0,"set":null,"topic":null,"unsure":true},
            {"area":"Physics","citation":null,"context":null,"correctAnswer":"Newton","explanation":"Force is measured in newtons.",
            "format":"multipleChoice","itemId":"00000000-0000-4000-8000-0000000000ff","learnerAnswer":null,"number":15,"outcome":"blank",
            "question":"What is the SI unit of force?","options":null,"seconds":0,"set":null,"topic":null,"unsure":true}]"""

        const val STATEMENT =
            """{"area":"Mathematics","citation":null,"context":null,"correctAnswer":"false","explanation":"Zero is even.",
            "format":"trueFalse","itemId":"$ITEM_TWO","learnerAnswer":"true","number":2,"outcome":"wrong",
            "question":"Zero is an odd number.","options":null,"seconds":0,"set":null,"topic":null,"unsure":false}"""

        const val BLANK_STATEMENT =
            """{"area":"Mathematics","citation":null,"context":null,"correctAnswer":"false","explanation":"Zero is even.",
            "format":"trueFalse","itemId":"$ITEM_TWO","learnerAnswer":null,"number":2,"outcome":"blank",
            "question":"Zero is an odd number.","options":null,"seconds":0,"set":null,"topic":null,"unsure":false}"""
    }
}
