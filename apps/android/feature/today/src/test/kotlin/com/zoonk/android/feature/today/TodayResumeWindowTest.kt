package com.zoonk.android.feature.today

import android.content.pm.ActivityInfo
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class TodayResumeWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    @After
    fun close() = main.cancel()

    @Test
    fun theLimitSurvivesAResizeUntilAnotherGoalIsSelected() {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = ComponentActivity::class.java.name
                packageName = application.packageName
            },
        )
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), main)
        val api = FakeTodayApi(emptyList()).apply { resumeFailure = ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED") }
        val store = TodayStore(api, cache, main, timeZone = { "UTC" })
        val summary = learnerSummary()
        val paused = summary.goals.single().copy(status = LearnerSummaryGoal.Status.PAUSED)
        val other = paused.copy(id = UUID.randomUUID(), displayName = "Learn French")
        val active =
            paused.copy(
                id = UUID.randomUUID(),
                isActive = false,
                displayName = "Photography",
                status = LearnerSummaryGoal.Status.ACTIVE,
            )
        val limited = summary.copy(goals = listOf(paused, other.copy(isActive = false), active))
        val resume = rule.onNodeWithText(appString(R.string.today_resume))
        val goals = rule.onNodeWithText(appString(R.string.goal_switcher_your_goals))
        val message = rule.onNodeWithText(appString(R.string.plan_goal_limit_reached))

        fun ComponentActivity.show(app: AppContainer) {
            app.today.today.replace(TodayRead.GoalNotActive)
            setContent {
                viewModel { todayViewModel(cache, store) }
                ZoonkTheme { TodayScreen(app, rememberAppNavigator()) }
            }
        }

        ActivityScenario.launch(ComponentActivity::class.java).use { scenario ->
            val first = AppContainer.preview(application)
            first.learnerSummary.summary.replace(limited)
            scenario.onActivity { it.show(first) }
            resume.performClick()
            goals.assertIsDisplayed()
            message.assertIsDisplayed()

            setWindowQualifiers("w1280dp-h900dp")
            scenario.recreate()
            val next = AppContainer.preview(application)
            scenario.onActivity { it.show(next) }
            rule.runOnIdle { next.learnerSummary.summary.replace(limited) }
            goals.assertIsDisplayed()
            message.assertIsDisplayed()

            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            scenario.onActivity { it.show(next) }
            goals.assertIsDisplayed()
            message.assertIsDisplayed()

            rule.runOnIdle {
                next.learnerSummary.summary.replace(
                    limited.copy(activeGoalId = other.id, goals = listOf(paused.copy(isActive = false), other, active)),
                )
            }
            resume.assertIsDisplayed()
            message.assertDoesNotExist()
            rule.runOnIdle { next.learnerSummary.summary.replace(limited) }
            resume.assertIsDisplayed()
            goals.assertDoesNotExist()
        }
    }
}
