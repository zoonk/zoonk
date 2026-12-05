package com.zoonk.android.feature.plan

import android.content.pm.ActivityInfo
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PlanArchiveWindowTest {
    @get:Rule val rule: ComposeTestRule = createEmptyComposeRule()

    @Test
    fun anArchiveCompletedBetweenWindowsLeavesPlanAfterItsGoalDisappears() = archiveBetweenWindows(Change.NoGoal)

    @Test
    fun aPendingArchiveDoesNotLeaveTheGoalSwitchedToBeforeItSaves() = archiveBetweenWindows(Change.SwitchBeforeSave)

    @Test
    fun anArchiveCompletedBetweenWindowsLeavesPlanAfterItsRefreshSelectsAnotherGoal() = archiveBetweenWindows(Change.NextGoal)

    @Test
    fun aSavedArchiveDoesNotLeaveAGoalSwitchedToBetweenWindows() = archiveBetweenWindows(Change.SwitchAfterSave)

    private enum class Change { NoGoal, NextGoal, SwitchBeforeSave, SwitchAfterSave }

    private fun archiveBetweenWindows(change: Change) {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = PlanArchiveTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val held = CompletableDeferred<Unit>()
        val api = FakePlanApi().apply { statusGate = held }
        val summary = learnerSummary()
        val goal = summary.goals.first()
        val other = goal.copy(id = UUID.fromString("00000000-0000-0000-0000-000000000002"), isActive = false, displayName = "Learn French")
        val switched = summary.copy(activeGoalId = other.id, goals = listOf(goal.copy(isActive = false), other.copy(isActive = true)))
        val app = AppContainer.preview(application)
        app.learnerSummary.summary.replace(summary.copy(goals = listOf(goal, other)))
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope)
        val switching = GoalSwitch { true }
        val navigation = PlanNavigationModel(switching)
        val model = PlanViewModel(PlanStore(api, cache), goal.id, app.writingWaits, navigation)
        PlanArchiveWindow.app = app
        val scenario = ActivityScenario.launch(PlanArchiveTestActivity::class.java)
        try {
            scenario.onActivity {
                it.viewModelStore.put("androidx.lifecycle.ViewModelProvider.DefaultKey:${PlanNavigationModel::class.java.name}", navigation)
                it.viewModelStore.put("plan-${goal.id}", model)
                it.compose()
            }
            rule.waitForIdle()
            scenario.onActivity { model.setStatus(LearnerSummaryGoal.Status.ARCHIVED) }

            fun switchGoal() {
                scenario.onActivity {
                    scope.launch {
                        switching.select(other.id, shown = emptyList(), shows = { true })
                        app.learnerSummary.summary.replace(switched)
                    }
                }
                rule.waitForIdle()
            }
            if (change == Change.SwitchBeforeSave) {
                switchGoal()
                assertEquals(AppTab.Plan, PlanArchiveWindow.navigator.selectedTab)
            }
            setWindowQualifiers("w1280dp-h900dp")
            scenario.recreate()
            held.complete(Unit)
            shadowOf(android.os.Looper.getMainLooper()).idle()
            if (change == Change.SwitchAfterSave) switchGoal()
            app.learnerSummary.summary.replace(
                if (change ==
                    Change.NoGoal
                ) {
                    summary.copy(goals = emptyList())
                } else {
                    switched.copy(goals = listOf(other.copy(isActive = true)))
                },
            )
            val expected = if (change == Change.SwitchBeforeSave || change == Change.SwitchAfterSave) AppTab.Plan else AppTab.Today
            scenario.onActivity { it.compose() }
            rule.waitForIdle()
            assertEquals(expected, PlanArchiveWindow.navigator.selectedTab)
            assertNull(model.event.value)
            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            scenario.onActivity { it.compose() }
            rule.waitForIdle()
            assertEquals(expected, PlanArchiveWindow.navigator.selectedTab)
        } finally {
            scenario.close()
            scope.cancel()
        }
    }
}

object PlanArchiveWindow {
    lateinit var app: AppContainer
    lateinit var navigator: AppNavigator
}

class PlanArchiveTestActivity : ComponentActivity() {
    fun compose() {
        setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                PlanArchiveWindow.navigator = navigator
                val started =
                    androidx.compose.runtime.saveable
                        .rememberSaveable { androidx.compose.runtime.mutableStateOf(false) }
                androidx.compose.runtime.LaunchedEffect(Unit) {
                    if (!started.value) {
                        navigator.select(AppTab.Plan)
                        started.value = true
                    }
                }
                if (navigator.selectedTab == AppTab.Plan) PlanScreen(PlanArchiveWindow.app, navigator)
            }
        }
    }
}
