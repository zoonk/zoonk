package com.zoonk.android.feature.onboarding.setup

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestionViewOptionsInner
import com.zoonk.api.models.ProfileQuestionViewSaved
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * An answer goes out behind the next screen from the setup's view model: a width change, a fold or a rotation while it
 * saves keeps the answer and what it comes back with.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SetupLayoutChangeTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<SetupTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun anAnswerThatDidNotGoThroughWhileTheWindowWidensAndNarrowsIsKeptForTryAgain() {
        val held = startSaving()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        held.complete(Unit)
        rule.waitForIdle()

        assertTrue(setupModel().flow.queue.failed)
        assertEquals(
            listOf(PathOnboardingStep.ADDRESS_FORM),
            setupModel()
                .flow.queue.answers
                .map { it.step },
        )
    }

    private fun setupModel(): GoalSetupViewModel {
        lateinit var model: GoalSetupViewModel
        scenario.onActivity { model = ViewModelProvider(it)[GoalSetupViewModel::class.java] }
        return model
    }

    /** The setup's profile step, its form answered and Continue tapped, the save held until completed, then failing. */
    private fun startSaving(): CompletableDeferred<Unit> {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = SetupTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        val form =
            ProfileQuestionView(
                ProfileQuestion.ADDRESS_FORM,
                listOf(
                    ProfileQuestionViewOptionsInner(null, "neutral", "Neutral"),
                    ProfileQuestionViewOptionsInner(null, "feminine", "Feminine"),
                ),
                ProfileQuestionViewSaved(emptyList(), emptyList(), ""),
                null,
                1,
            )
        val api =
            FakeOnboardingApi().apply {
                refusal = ApiException(ApiError.Network)
                setup = {
                    setupView(listOf("addressForm", "plan")).let {
                        it.copy(profile = it.profile.copy(questions = listOf(form)))
                    }
                }
            }
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        SetupTest.visible = true
        SetupTest.store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        SetupTest.plans = PlanStore(FakePlanApi().apply { shownPlan = planOf() }, cache)
        scenario = ActivityScenario.launch(SetupTestActivity::class.java)

        rule.onNodeWithText("Neutral").performClick()
        val held = CompletableDeferred<Unit>()
        api.answerGate = held
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        return held
    }
}

/** What outlives [SetupTestActivity]'s recreations, as the app's container does. */
object SetupTest {
    /** False while the learner is away from the setup, its view model kept, as a screen over it keeps it. */
    var visible by mutableStateOf(true)
    lateinit var store: OnboardingStore
    lateinit var plans: PlanStore
    lateinit var navigator: AppNavigator
}

class SetupTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                SetupTest.navigator = rememberAppNavigator()
                if (SetupTest.visible) {
                    GoalSetupScreen(AppRoute.GoalSetup(GOAL_ID, personalize = true), SetupTest.store, SetupTest.plans, SetupTest.navigator)
                }
            }
        }
    }
}
