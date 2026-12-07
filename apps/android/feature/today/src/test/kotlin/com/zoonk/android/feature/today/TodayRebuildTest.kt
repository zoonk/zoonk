package com.zoonk.android.feature.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.FakeStudyApi
import com.zoonk.android.feature.session.StudyOpener
import com.zoonk.android.feature.session.day
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Today
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** The new lessons' row follows Today's reads: a retry shows as preparing only until a read sees the new run. */
@RunWith(AndroidJUnit4::class)
class TodayRebuildTest {
    @get:Rule
    val rule = createComposeRule()

    @Test
    fun aRetriedRebuildThatStopsAgainOffersTryAgain() {
        var rebuild by mutableStateOf(Today.Rebuild.FAILED)
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val study = FakeStudyApi()
        val viewModel =
            TodayViewModel(
                StudyOpener(study, study::writeLesson, cache, timeZone = { "UTC" }),
                TodayStore(FakeTodayApi(emptyList()), cache, scope, timeZone = { "UTC" }),
                PlanStore(FakePlanApi(), cache),
                unusedFocusTests(cache),
            )

        rule.setContent {
            val today = decodeFixture<Today>("today", "notice" to "rebuild", "rebuild" to rebuild.value)
            val state = TodayNoticeState(TodayRead.Day(today, day()), settled = true, viewModel = viewModel, navigate = {})
            ZoonkTheme { TodayNotice(state, SuggestionLayout.Line) }
        }

        rule.onNodeWithText(appString(R.string.plan_try_again)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.country_rebuild_title)).assertExists()

        rebuild = Today.Rebuild.PREPARING
        rule.waitForIdle()
        rebuild = Today.Rebuild.FAILED
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.country_rebuild_failed_title)).assertExists()
        rule.onNodeWithText(appString(R.string.plan_try_again)).assertExists()
    }
}
