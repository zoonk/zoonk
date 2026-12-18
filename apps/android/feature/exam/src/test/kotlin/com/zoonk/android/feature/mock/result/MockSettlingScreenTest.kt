package com.zoonk.android.feature.mock.result

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.mock.runner.FakeMockRunApi
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.mock.runner.MockScreen
import com.zoonk.android.feature.mock.runner.RUN_BLOCK
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MockExam
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration

/**
 * The report's last step while what the mock earned is still being recorded: its plan offer shows from the first render
 * and waits, so nothing takes Continue's place under the learner's finger.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class MockSettlingScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private lateinit var navigator: AppNavigator

    // Fails: the learner presses an offer before the mock can take its answer, or never sees it until it settles.
    @Test
    fun theOfferShowsDisabledWhileSettlingAndEnabledOnceSettled() {
        val api = show(mock(settling = true, adapt = true))
        continueToPlan()

        compose.onNodeWithText(appString(R.string.mock_result_skip_them)).assertIsNotEnabled()
        compose.onNodeWithText(appString(R.string.mock_result_keep_them)).assertIsNotEnabled()

        settle(api, mock(settling = false, adapt = true))

        compose.onNodeWithText(appString(R.string.mock_result_skip_them)).assertIsEnabled()
        compose.onNodeWithText(appString(R.string.mock_result_keep_them)).assertIsEnabled()
    }

    // Fails: a tap meant for Continue skips lessons the learner never chose to skip, or runs past the offer.
    @Test
    fun aStepWithAnOfferShowsNoContinueToQueueAndATapWhileSettlingAnswersNothing() {
        val api = show(mock(settling = true, adapt = true))
        continueToPlan()

        assertTrue(continueButtons().isEmpty())
        compose.onNodeWithText(appString(R.string.mock_result_skip_them)).performClick()
        settle(api, mock(settling = false, adapt = true))

        assertEquals(emptyList<Any>(), api.offers)
        assertTrue(navigator.isTaskOpen)
        compose.onNodeWithText(appString(R.string.mock_result_skip_them)).assertIsEnabled()
    }

    // Fails: a Continue pressed while the mock settles stays busy for good when it earned nothing.
    @Test
    fun aQueuedContinueWithNothingEarnedGoesOnOnceSettled() {
        val api = show(mock(settling = true, adapt = false))
        continueToPlan()

        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.waitForIdle()
        assertTrue(navigator.isTaskOpen)

        settle(api, mock(settling = false, adapt = false))

        assertFalse(navigator.isTaskOpen)
    }

    @Test
    fun backRetracesTheFeedbackOnlyWhenTheLearnerOpenedIt() {
        show(
            finishedMock(
                result = result(extra = """"total":0,"correct":0,"areas":[],"topics":[]"""),
                extra = """"essays":[${gradedEssay()},${pendingEssay(ESSAY_TWO)}]""",
            ),
        )
        val open = appString(R.string.mock_result_see_feedback)
        val back = appString(R.string.navigation_back)
        val next = appString(R.string.steps_continue)
        compose.onNodeWithText(next).performClick()
        compose.onNodeWithContentDescription(back).performClick()
        compose.onNodeWithText(open).performClick()
        compose.onNodeWithText(next).performClick()
        compose.onNodeWithContentDescription(back).performClick()
        compose.onNodeWithText(appString(R.string.essay_your_text)).assertExists()
        compose.onNodeWithContentDescription(back).performClick()
        compose.onNodeWithText(open).assertExists()
    }

    @Test
    fun aQueuedContinueSurvivesTheLastGradeAndBackKeepsTheWalk() {
        val api = show(lastAnswer(pendingEssay(grading = true)))
        val next = appString(R.string.steps_continue)
        val open = appString(R.string.mock_result_see_feedback)
        val back = appString(R.string.navigation_back)
        compose.onNodeWithText(next).performClick()
        settle(api, lastAnswer(gradedEssay()))
        compose.onNodeWithText(open).assertExists()
        compose.onNodeWithText(next).assertIsNotEnabled()
        settle(api, lastAnswer(gradedEssay(), settling = false))
        compose.onNodeWithText(open).assertDoesNotExist()
        compose.onNodeWithContentDescription(back).performClick()
        compose.onNodeWithText(open).performClick()
        compose.onNodeWithText(next).performClick()
        compose.onNodeWithContentDescription(back).performClick()
        compose.onNodeWithText(appString(R.string.essay_your_text)).assertExists()
    }

    private fun lastAnswer(
        essay: String,
        settling: Boolean = true,
    ) = finishedMock(
        result = result(extra = """"total":0,"correct":0,"areas":[],"topics":[]"""),
        extra = """"goalId":null,"settling":$settling,"essays":[$essay],"reached":{"energy":80,"level":null}""",
    )

    private fun mock(
        settling: Boolean,
        adapt: Boolean,
    ): MockExam =
        finishedMock(
            result = result(extra = """"preparation":{"after":0.48,"before":0.41}""".takeUnless { settling }.orEmpty()),
            extra =
                """"settling":$settling""" +
                    ""","adapt":{"skip":{"lessons":2,"topics":["Addition","Fractions"]}}""".takeIf { adapt }.orEmpty(),
        )

    private fun continueButtons() =
        compose.onAllNodes(hasText(appString(R.string.steps_continue)) and hasClickAction()).fetchSemanticsNodes()

    private fun continueToPlan() {
        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.waitForIdle()
    }

    /** The next read finds it settled: the screen reads a settling mock every second at first. */
    private fun settle(
        api: FakeMockRunApi,
        settled: MockExam,
    ) {
        api.mock = settled
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(2))
        compose.waitForIdle()
    }

    private fun show(mock: MockExam): FakeMockRunApi {
        val api = FakeMockRunApi(mock)
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            val scope = remember { CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate) }
            val store =
                remember {
                    MockRunStore(
                        api,
                        AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope),
                        DraftStore(folder.root, scope),
                    ) { "UTC" }
                }
            navigator = rememberAppNavigator()
            remember { navigator.open(AppRoute.Mock(RUN_BLOCK)) }
            ZoonkTheme { Surface { MockScreen(AppRoute.Mock(RUN_BLOCK), app, navigator, store) } }
        }
        compose.waitForIdle()
        return api
    }
}
