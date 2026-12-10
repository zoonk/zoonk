package com.zoonk.android.feature.onboarding.start

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.GoalUnderstandingInput
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * A pick on "What do you want to do?" waits for the pasted material to register: a width change while it does keeps the
 * pick, and Back takes it back, so nothing is read and no questions open for a choice the learner left.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class IntentPickVisitTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<IntentTestActivity>
    private val api = FakeOnboardingApi()

    @After
    fun close() = scenario.close()

    @Test
    fun aPickGoesOnThroughAWidthChange() {
        val held = pickWhileRegistering(R.string.onboarding_intent_exam)

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(GoalUnderstandingInput.MaterialIntent.EXAM, api.understandCalls.single().materialIntent)
    }

    @Test
    fun backTakesBackAPickThatWouldBeRead() {
        val held = pickWhileRegistering(R.string.onboarding_intent_exam)

        leaveTheChoice(held)

        assertTrue(api.understandCalls.isEmpty())
    }

    @Test
    fun backTakesBackAPickThatWouldOpenQuestions() {
        val held = pickWhileRegistering(R.string.onboarding_intent_questions)

        leaveTheChoice(held)
    }

    /** Back to the box while the material registers: the box stays, with the material it registered. */
    private fun leaveTheChoice(held: CompletableDeferred<Unit>) {
        scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        rule.waitForIdle()
        held.complete(Unit)
        rule.waitForIdle()

        val vm = model()
        assertEquals(StartScreen.Entry, vm.flow.screen)
        assertNotNull(
            vm.composer.chips
                .single()
                .source,
        )
        rule.onNodeWithText("BIO 110 — Introductory Biology").assertExists()
    }

    private fun model(): StartGoalViewModel {
        lateinit var model: StartGoalViewModel
        scenario.onActivity { model = ViewModelProvider(it)[StartGoalViewModel::class.java] }
        return model
    }

    /** A syllabus pasted with no words, sent, and [choice] tapped while its registration is held until completed. */
    private fun pickWhileRegistering(choice: Int): CompletableDeferred<Unit> {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = IntentTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        IntentTest.store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        IntentTest.allowance = cache.resource<AllowanceResponse>(Audience.SignedIn) { null }
        scenario = ActivityScenario.launch(IntentTestActivity::class.java)

        rule.onNode(hasSetTextAction()).performTextInput(SYLLABUS)
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_intent_title)).assertExists()
        val held = CompletableDeferred<Unit>()
        api.attachGate = held
        rule.onNodeWithText(appString(choice)).performClick()
        rule.waitForIdle()
        assertEquals(1, api.attachRequests.size)
        return held
    }
}

private val SYLLABUS =
    "BIO 110 — Introductory Biology\n" + (1..30).joinToString("\n") { "Week $it: cells, genetics and evolution, with a lab on Thursday." }

/** What outlives [IntentTestActivity]'s recreations, as the app's container does. */
object IntentTest {
    lateinit var store: OnboardingStore
    lateinit var allowance: Resource<AllowanceResponse>
}

class IntentTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                StartGoalScreen(
                    AppRoute.StartGoal(),
                    IntentTest.store,
                    IntentTest.allowance,
                    sessionKey = "local-a",
                    canAttach = true,
                    rememberAppNavigator(),
                )
            }
        }
    }
}
