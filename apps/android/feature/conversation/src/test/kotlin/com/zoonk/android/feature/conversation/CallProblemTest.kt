package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.livecall.LiveCallFailure
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Instant

@RunWith(AndroidJUnit4::class)
class CallProblemTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val clock by lazy { TestClock(compose.mainClock) }

    /**
     * A call refused for the month's cap: once the day comes on the open screen, nothing ran out, so no title
     * says it did, and the bar offers Start call, which starts the call again.
     */
    @Test
    fun aRefusedCallOffersStartTheCallOnceItsDayComes() {
        var retries = 0
        compose.setContent {
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme {
                    val limit = remember { Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, clock.opening) }
                    CallProblem(
                        CallProblemKind.Failed(LiveCallFailure.Limit, limit),
                        title = "Lucía",
                        actions = CallProblemActions({}, onRetry = { retries++ }, {}, {}, {}),
                    )
                }
            }
        }

        compose.onNodeWithText(appString(R.string.limit_call_time_used)).assertExists()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        val line = compose.onNodeWithText(appString(R.string.limit_more_later_today_or_subscribe)).getBoundsInRoot().top

        clock.passOpening()
        compose.waitUntil(10_000) { compose.onAllNodesWithText(appString(R.string.conversation_start)).fetchSemanticsNodes().isNotEmpty() }
        // The title's room stays, so the line under it doesn't move.
        assertEquals(line, compose.onNodeWithText(appString(R.string.limit_try_again_now)).getBoundsInRoot().top)
        compose.onNodeWithText(appString(R.string.limit_call_time_used)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.limit_call_time_back)).assertExists()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()

        assertEquals(1, retries)
    }
}
