package com.zoonk.android.feature.onboarding.setup

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performCustomAccessibilityActionWithLabel
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.orderQuestion
import com.zoonk.android.feature.onboarding.placementAttemptOf
import com.zoonk.android.feature.onboarding.placementOf
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.closeBook
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.TapAnswer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * A placement question spreads across an open book's fold, its answer on the page after it. An answer not yet
 * confirmed stays as the book opens, closes (which recreates the screen) and opens again.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w852dp-h883dp")
class QuestionSpreadTest {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val api =
        FakeOnboardingApi().apply {
            setup = { setupView(listOf("placement", "plan")) }
            sitting = { placement.copy(attempt = placementAttemptOf()) }
        }
    private val restoration = StateRestorationTester(rule)

    private fun showQuestion() {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        restoration.setContent {
            ZoonkTheme {
                GoalSetupScreen(
                    AppRoute.GoalSetup(GOAL_ID, personalize = true),
                    store,
                    PlanStore(FakePlanApi(), cache),
                    rememberAppNavigator(),
                )
            }
        }
        rule.onNodeWithText(appString(R.string.placementtest_start)).performClick()
        rule.waitForIdle()
    }

    private fun open() = rule.unfoldBook(folds)

    private fun close() = rule.closeBook(folds)

    /** Android recreates the screen as the book folds; window-testing tells the new one of no fold. */
    private fun recreate() {
        restoration.emulateSavedInstanceStateRestore()
        rule.waitForIdle()
    }

    @Test
    fun aPickStaysPickedAsTheBookOpensClosesAndOpensAgain() {
        showQuestion()
        rule.onNodeWithText("A district court").performScrollTo().performClick()

        for (change in listOf(::open, ::close, ::open, ::recreate, ::open)) {
            change()
            rule.onNodeWithText("A district court").assertIsSelected()
            rule.onNodeWithText(appString(R.string.onboarding_placement_confirm)).assertIsEnabled()
        }
    }

    /** The plan so far leaves: beside it, the answers and the bar would split at different places and squeeze the buttons. */
    @Test
    @Config(qualifiers = "w891dp-h411dp-land")
    fun aPhoneOnItsSideKeepsConfirmUnderTheAnswers() {
        showQuestion()

        val answer = rule.onNodeWithText("A district court").getUnclippedBoundsInRoot()
        val confirm = rule.onNodeWithText(appString(R.string.onboarding_placement_confirm)).getUnclippedBoundsInRoot()
        assertTrue("the answers face their question: $answer", answer.left >= 445.dp)
        assertTrue("Confirm keeps a button's width: $confirm", confirm.right - confirm.left >= 100.dp)
    }

    @OptIn(ExperimentalTestApi::class)
    @Test
    fun anOrderStaysPlacedAsTheBookOpensClosesAndOpensAgain() {
        api.placement = placementOf(next = orderQuestion())
        showQuestion()
        val trial = rule.onNodeWithText("Trial")
        val discovery = rule.onNodeWithText("Discovery")
        val shift = discovery.fetchSemanticsNode().boundsInRoot.center - trial.fetchSemanticsNode().boundsInRoot.center
        trial.performTouchInput {
            down(center)
            advanceEventTime(viewConfiguration.longPressTimeoutMillis + 100)
            moveTo(center + shift)
            up()
        }
        rule.onNodeWithText("Answer").performCustomAccessibilityActionWithLabel(appString(R.string.activities_sortable_move_up))

        for (change in listOf(::open, ::close, ::open, ::recreate, ::open)) {
            change()
            val row = rule.onNodeWithText("Answer").fetchSemanticsNode()
            assertEquals(0, row.config[SemanticsProperties.CollectionItemInfo].rowIndex)
            rule.onNodeWithText(appString(R.string.onboarding_placement_confirm)).assertIsEnabled()
        }
        assertEquals(0, api.placementAnswers.size)
        rule.onNodeWithText(appString(R.string.onboarding_placement_confirm)).performClick()
        val answer = api.placementAnswers.single().answer as TapAnswer.OrderAnswerValue
        assertEquals(listOf(1L, 0L, 3L, 2L), answer.value.order)
    }
}
