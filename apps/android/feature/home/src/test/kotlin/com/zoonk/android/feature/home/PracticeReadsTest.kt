package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.CountingApi
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.settle
import com.zoonk.android.feature.stages.learnerSummary
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class PracticeReadsTest {
    @get:Rule
    val rule = createComposeRule()

    private val api =
        CountingApi(
            mapOf(
                PRACTICE to
                    """
                    {"goalId":"$GOAL","mock":{"minutes":120},"mistakes":{"count":4},
                     "calls":null,"lessons":{"count":9},"mindMaps":{"count":2}}
                    """,
            ),
        )

    @After
    fun stop() = api.close()

    @Test
    fun returningToPracticeReusesOneReadForAllCounts() {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token-a", "local-a")), scope)
        val learn = LearnStore(LiveLearnApi(api.clients), cache, scope, timeZone = { "UTC" })
        var showing by mutableStateOf(true)
        rule.setContent {
            ZoonkTheme {
                if (showing) PracticeRows(learn.practice[GOAL], navigate = {})
            }
        }
        rule.settle(learn.practice[GOAL])
        rule.runOnIdle { showing = false }
        rule.waitForIdle()
        rule.runOnIdle { showing = true }
        rule.settle(learn.practice[GOAL])

        assertEquals(1, api.requests(PRACTICE))
        assertEquals(0, api.requests(MOCKS))
        assertEquals(0, api.requests(MISTAKES))
    }

    @Test
    fun aPausedExamGoalNeverReadsItsMocks() {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token-a", "local-a")), scope)
        val learn = LearnStore(LiveLearnApi(api.clients), cache, scope, timeZone = { "UTC" })
        val viewModel =
            learnViewModel(cache, learn)

        rule.setContent {
            ZoonkTheme {
                GoalAtRestPage(
                    PAUSED_EXAM,
                    activeGoals = {},
                    viewModel,
                    PaddingValues(),
                    navigate = {},
                )
            }
        }
        rule.waitForIdle()

        assertEquals(0, api.requests(PRACTICE))
        assertEquals(0, api.requests(MOCKS))
        assertEquals(0, api.requests(MISTAKES))
    }

    private companion object {
        val GOAL: UUID = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00")
        const val PRACTICE = "/practice"
        val MOCKS = "/goals/$GOAL/mocks"
        const val MISTAKES = "/me/mistakes"
        val PAUSED_EXAM =
            learnerSummary(kind = "exam", title = "ENEM")
                .goals
                .single()
                .copy(id = GOAL, status = LearnerSummaryGoal.Status.PAUSED)
    }
}
