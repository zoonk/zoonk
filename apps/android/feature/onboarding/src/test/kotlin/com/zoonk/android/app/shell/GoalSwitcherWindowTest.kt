package com.zoonk.android.app.shell

import android.content.pm.ActivityInfo
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.AT_THE_LIMIT
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.activeGoals
import com.zoonk.android.feature.plan.ActiveGoalsMenu
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LearnerSummaryWaitingGoal
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class GoalSwitcherWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private val application = RuntimeEnvironment.getApplication()

    @Before
    fun registerWindow() {
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = GoalSwitcherTestActivity::class.java.name
                packageName = application.packageName
            },
        )
    }

    @Test
    fun anActiveGoalSavesOnceAcrossAResize() = switchGoal(saved = true, leave = false)

    @Test
    fun aFailedSwitchIsReportedOnceAfterAResize() = switchGoal(saved = false, leave = false)

    @Test
    fun leavingTheTabDoesNotCancelTheSwitch() = switchGoal(saved = true, leave = true)

    @Test
    fun aFailedSwitchIsNotReportedOnTheNextVisit() = switchGoal(saved = false, leave = true)

    private fun switchGoal(
        saved: Boolean,
        leave: Boolean,
    ) {
        val app = AppContainer.preview(application)
        val goals = learnerSummary().goals
        val picked = goals.single()
        val answer = CompletableDeferred<Boolean>()
        val writes = mutableListOf<UUID>()
        val switching =
            GoalSwitch {
                writes += it
                answer.await()
            }
        val model = GoalSelectionViewModel(app.sessions) { switching.select(it, emptyList()) { true } }
        val visible = mutableStateOf(true)
        lateinit var host: SnackbarHostState

        fun GoalSwitcherTestActivity.menu() {
            setContent {
                ZoonkTheme {
                    host = rememberWindowSnackbars(app.snackbars)
                    if (visible.value) ActiveGoalsMenu(goals, rememberGoalSelection(app))
                }
            }
        }

        ActivityScenario.launch(GoalSwitcherTestActivity::class.java).use { scenario ->
            scenario.onActivity {
                it.viewModelStore.put("androidx.lifecycle.ViewModelProvider.DefaultKey:${GoalSelectionViewModel::class.java.name}", model)
                it.menu()
            }
            rule.onNodeWithText(appString(R.string.goal_switcher_your_goals)).performClick()
            rule.onNodeWithText(picked.displayName).performClick()
            rule.waitForIdle()
            assertEquals(picked.id, switching.pending.value)
            if (leave) {
                rule.runOnIdle { visible.value = false }
                rule.waitForIdle()
            }
            setWindowQualifiers("w1280dp-h900dp")
            scenario.recreate()
            answer.complete(saved)
            shadowOf(android.os.Looper.getMainLooper()).idle()
            visible.value = true
            scenario.onActivity { it.menu() }
            rule.waitForIdle()
            assertEquals(if (saved) 1L else 0L, switching.revision)
            assertNull(switching.pending.value)
            val message = if (!saved && !leave) appString(R.string.goal_switcher_failed) else null
            assertEquals(message, host.currentSnackbarData?.visuals?.message)
            rule.runOnIdle { host.currentSnackbarData?.dismiss() }
            rule.waitForIdle()
            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            scenario.onActivity { it.menu() }
            rule.waitForIdle()
            assertNull(host.currentSnackbarData)
            assertEquals(listOf(picked.id), writes)
        }
    }

    @Test
    fun aStartCompletedBetweenWindowsOpensSetupAfterItsWaitingRowDisappears() {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val gate = CompletableDeferred<Unit>()
        val api = FakeOnboardingApi().apply { createGate = gate }
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val store = OnboardingStore(api, AppCache(session, scope), session) { SignInResult.SignedIn }
        val app = AppContainer.preview(application)
        val waiting =
            ApiJson.decodeFromString<LearnerSummaryWaitingGoal>(
                """
                {"displayName":"Bar exam","id":"waiting-1","languageFlag":null,"locked":true,
                 "input":{"dailyMinutes":15,"goals":[{"kind":"exam","language":"en","prompt":"pass the bar exam","title":"Bar exam"}]}}
                """.trimIndent(),
            )
        app.learnerSummary.summary.replace(learnerSummary().copy(goals = activeGoals(), waitingGoals = listOf(waiting)))
        val allowance = app.subscriptions.allowance
        allowance.replace(AT_THE_LIMIT)
        allowance.invalidate()
        GoalSwitcherWindow.app = app
        GoalSwitcherWindow.model = GoalSwitcherViewModel(store)
        val scenario = ActivityScenario.launch(GoalSwitcherTestActivity::class.java)
        try {
            scenario.onActivity {
                it.viewModelStore.put(
                    "androidx.lifecycle.ViewModelProvider.DefaultKey:${GoalSwitcherViewModel::class.java.name}",
                    GoalSwitcherWindow.model,
                )
                it.compose()
            }
            rule.onNodeWithContentDescription(appString(R.string.goal_switcher_current_goal, "Learn Python")).performClick()
            rule.onNodeWithText("Bar exam").performClick()
            val pause = rule.onNodeWithContentDescription(appString(R.string.goal_switcher_pause_goal, "Learn Python"))
            pause.assertDoesNotExist()
            rule.runOnIdle { allowance.replace(AT_THE_LIMIT) }
            pause.performClick()
            rule.waitForIdle()

            assertEquals(learnerSummary().goals.first().id, GoalSwitcherWindow.model.pausing)
            val opening = GoalSwitcherWindow.model.makeRoomSheet.number
            setWindowQualifiers("w1280dp-h900dp")
            scenario.recreate()
            // The write and summary refresh land before the new window composes its restored sheet.
            gate.complete(Unit)
            rule.waitForIdle()
            shadowOf(android.os.Looper.getMainLooper()).idle()
            assertEquals(opening, GoalSwitcherWindow.model.makeRoomSheet.number)
            assertEquals(
                GOAL_ID,
                GoalSwitcherWindow.model.startedFromSheet.value
                    ?.ids
                    ?.first(),
            )
            app.learnerSummary.summary.replace(learnerSummary())
            scenario.onActivity { it.compose() }
            rule.waitForIdle()

            assertEquals(AppRoute.GoalSetup(GOAL_ID), GoalSwitcherWindow.navigator.currentRoute)
            assertNull(GoalSwitcherWindow.model.startedFromSheet.value)
            GoalSwitcherWindow.navigator.back()
            rule.waitForIdle()
            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            scenario.onActivity { it.compose() }
            rule.waitForIdle()
            assertEquals(AppRoute.Today, GoalSwitcherWindow.navigator.currentRoute)
        } finally {
            scenario.close()
            scope.cancel()
        }
    }
}

object GoalSwitcherWindow {
    lateinit var app: AppContainer
    lateinit var model: GoalSwitcherViewModel
    lateinit var navigator: AppNavigator
}

class GoalSwitcherTestActivity : ComponentActivity() {
    fun compose() {
        setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                GoalSwitcherWindow.navigator = navigator
                GoalSwitcher(GoalSwitcherWindow.app, navigator)
            }
        }
    }
}
