package com.zoonk.android.feature.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanApi
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Today
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class TodayRebuildTest {
    @get:Rule
    val rule = createComposeRule()

    @Test
    fun aRetriedRebuildThatStopsAgainOffersTryAgain() {
        var today by mutableStateOf(failedRebuild())
        today { today }

        rule.onNodeWithText(appString(R.string.plan_try_again)).performClick()

        today = today.copy(rebuild = Today.Rebuild.PREPARING)
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.country_rebuild_title)).assertExists()

        today = today.copy(rebuild = Today.Rebuild.FAILED)
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.country_rebuild_failed_title)).assertExists()
        rule.onNodeWithText(appString(R.string.plan_try_again)).assertExists()
    }

    @Test
    fun aRebuildThatStopsBeforeTodaySeesItPreparingCanBeRetriedAgain() {
        val response = CompletableDeferred<String>()
        val failed = failedRebuild()
        today(response) { failed }

        val retry = rule.onNodeWithText(appString(R.string.plan_try_again))
        retry.performClick()
        rule.runOnIdle { response.complete("run") }

        rule.onNodeWithText(appString(R.string.country_rebuild_failed_title)).assertExists()
        retry.assertIsEnabled()
    }

    @Test
    fun aRetryThatStartsAfterSwitchingGoalsLeavesTheOtherGoalsRetryVisible() {
        val response = CompletableDeferred<String>()
        var today by mutableStateOf(failedRebuild())
        val viewModel = today(response) { today }

        rule.onNodeWithText(appString(R.string.plan_try_again)).performClick()
        rule.runOnIdle {
            viewModel.endVisit()
            today = today.copy(goal = today.goal.copy(id = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01")))
        }

        rule.onNodeWithText(appString(R.string.plan_try_again)).assertIsEnabled()
        rule.runOnIdle { response.complete("run") }
        rule.onNodeWithText(appString(R.string.country_rebuild_failed_title)).assertExists()
        rule.onNodeWithText(appString(R.string.plan_try_again)).assertIsEnabled()
    }

    @Test
    fun aRetryThatFailsAfterLeavingTodaySaysNothingOnReturnToTheSameGoal() {
        val response = CompletableDeferred<String>()
        val viewModel = today(response) { failedRebuild() }

        rule.onNodeWithText(appString(R.string.plan_try_again)).performClick()
        rule.runOnIdle {
            viewModel.endVisit()
            response.completeExceptionally(ApiException(ApiError.Network))
        }

        rule.onNodeWithText(appString(R.string.country_rebuild_failed_body)).assertExists()
    }

    @Test
    fun aNoticeThisBuildDoesNotKnowShowsNothing() {
        var today by mutableStateOf(failedRebuild())
        val viewModel = today { today }
        rule.runOnIdle {
            viewModel.endVisit()
            today = today.copy(notice = unknownValue<Today>("Today.notice").notice, goal = today.goal.copy(id = UUID(0, 2)))
        }

        rule.onNodeWithText(appString(R.string.country_rebuild_failed_title)).assertDoesNotExist()
    }

    private fun today(
        response: CompletableDeferred<String>? = null,
        read: () -> Today,
    ): TodayViewModel {
        val viewModel = viewModel(response)
        rule.setContent {
            val state = TodayNoticeState(read().toRead(), settled = true, viewModel = viewModel, navigate = {})
            ZoonkTheme { TodayNotice(state, SuggestionLayout.Line) }
        }
        return viewModel
    }

    private fun viewModel(response: CompletableDeferred<String>? = null): TodayViewModel {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val planApi =
            object : PlanApi by FakePlanApi() {
                override suspend fun rebuild(
                    session: AuthenticatedSession,
                    goalId: UUID,
                ): String = response?.await() ?: "run"
            }
        return todayViewModel(cache, TodayStore(FakeTodayApi(listOf(failedRebuild())), cache, scope, timeZone = { "UTC" }), planApi)
    }

    private fun failedRebuild() = todayResponse("mid-block", "notice" to "rebuild", "rebuild" to "failed")
}
