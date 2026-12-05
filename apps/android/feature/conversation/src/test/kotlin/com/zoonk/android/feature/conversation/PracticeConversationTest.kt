package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.HeldRuns
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguagePracticeCall
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Instant
import java.util.Locale
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class PracticeConversationTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val chapter = UUID.fromString("00000000-0000-4000-8000-0000000000a1")
    private val started = UUID.fromString("00000000-0000-4000-8000-0000000000c2")
    private val requests = mutableListOf<CallRequest>()
    private val opened = mutableListOf<AppRoute>()
    private val clock by lazy { TestClock(compose.mainClock) }

    private fun show(
        start: CallStarter,
        call: LanguagePracticeCall = practiceCall(),
    ) {
        compose.setContent {
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme {
                    PracticeConversation(
                        call = call,
                        chapterId = chapter,
                        goalId = null,
                        start = start,
                        open = { opened += it },
                    )
                }
            }
        }
        compose.onNodeWithText(appString(R.string.conversation_practice)).performClick()
    }

    @Test
    fun aCallBeingWrittenShowsItsWaitThenStartsAgainAndOpensOnceWritten() {
        val runs = HeldRuns()
        val answers = ArrayDeque(listOf<CallStart>(CallStart.Writing("run-1"), CallStart.Started(started)))
        show(start = starting(answers, runs))
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()
        compose.waitForIdle()

        compose.onNodeWithText(appString(R.string.conversation_opens_when_ready)).assertExists()
        assertEquals(1, requests.size)

        runs.write()
        compose.waitForIdle()
        assertEquals(2, requests.size)
        assertEquals(listOf<AppRoute>(AppRoute.Conversation(started.toString())), opened)
    }

    @Test
    fun aCallWrittenAfterItsSheetWasReopenedStartsInTheNewOpening() {
        val runs = HeldRuns()
        val late = CompletableDeferred<CallStart>()
        val state = PracticeCallState(sheetOpen = true, minutes = 3)
        val starter =
            callStarter(runs) { request ->
                requests += request
                when (requests.size) {
                    1 -> CallStart.Writing("run-1")
                    2 -> late.await()
                    else -> CallStart.Started(started)
                }
            }
        compose.setContent {
            ZoonkTheme {
                PracticeConversation(practiceCall(), chapter, null, starter, { opened += it }, state = state)
            }
        }
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()
        compose.waitForIdle()
        runs.write()
        compose.waitForIdle()
        assertEquals(2, requests.size)
        compose.runOnIdle { state.sheetOpen = false }
        compose.waitForIdle()
        compose.runOnIdle { state.sheetOpen = true }
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()
        compose.waitForIdle()
        late.complete(CallStart.Writing("run-2"))
        compose.waitForIdle()
        assertEquals(3, requests.size)
        assertEquals(listOf<AppRoute>(AppRoute.Conversation(started.toString())), opened)
        assertEquals(false, state.sheetOpen)
    }

    /** The refusal's day comes while the sheet is open: Start is back, and tapping it asks the server again. */
    @Test
    fun aRefusedStartComesBackOnceItsDayComes() {
        show(
            start =
                callStarter(HeldRuns()) { request ->
                    requests += request
                    if (requests.size == 1) {
                        CallStart.Limited(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, clock.opening))
                    } else {
                        CallStart.Started(started)
                    }
                },
        )
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()

        compose.onNodeWithText(appString(R.string.limit_call_time_used)).assertExists()
        compose.onNodeWithText(appString(R.string.limit_more_later_today_or_subscribe)).assertExists()

        clock.passOpening()
        compose.waitUntil(
            LIFT_TIMEOUT,
        ) { compose.onAllNodesWithText(appString(R.string.conversation_start)).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText(appString(R.string.limit_try_again_now)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()
        compose.waitForIdle()

        assertEquals(2, requests.size)
        assertEquals(listOf<AppRoute>(AppRoute.Conversation(started.toString())), opened)
    }

    private fun refused(): CallStarter = callStarter(HeldRuns()) { error("A limited sheet never starts a call") }

    private fun minutes(count: Int) = formatMinutes(count, Locale.getDefault())

    private fun top(text: String) = compose.onNodeWithText(text).getBoundsInRoot().top

    /** As main: the limit keeps the sheet's shape, and its action box holds Subscribe alone for a free learner. */
    @Test
    fun aFreeLearnersLimitKeepsTheLengthsWithSubscribeAlone() {
        show(refused(), practiceCall(limit = limitJson("free", clock.opening)))

        compose.onNodeWithText(minutes(2)).assertExists()
        compose.onNodeWithText(appString(R.string.limit_call_time_used)).assertExists()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        compose.onNodeWithText(appString(R.string.conversation_start)).assertDoesNotExist()
    }

    /** A guest's limit has no date and never lifts: Create a free account alone, the same shape. */
    @Test
    fun aGuestsLimitOffersAnAccountAlone() {
        show(refused(), practiceCall(limit = """{"period":"total","tier":"guest"}"""))

        compose.onNodeWithText(appString(R.string.limit_create_account)).assertExists()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.conversation_start)).assertDoesNotExist()
    }

    /** With no call time left the server sends no lengths, and the sheet shows neither them nor their label. */
    @Test
    fun noLengthsShowNoLabel() {
        show(refused(), practiceCall(limit = limitJson("free", clock.opening), minutes = "[]", plusMinutes = "[]"))

        compose.onNodeWithText(appString(R.string.conversation_call_length)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
    }

    /** A Plus learner's lengths wait with Start; the existing pick starts once the limit lifts. */
    @Test
    fun thePickStaysDisabledWhileTheLimitHolds() {
        show(
            callStarter(HeldRuns()) { request ->
                requests += request
                CallStart.Started(started)
            },
            practiceCall(limit = limitJson("plus", clock.opening)),
        )

        compose.onNodeWithText(appString(R.string.conversation_start)).assertIsNotEnabled()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        compose.onNodeWithText(minutes(2)).assertIsNotEnabled()

        clock.passOpening()
        compose.waitUntil(LIFT_TIMEOUT) {
            compose.onAllNodesWithText(appString(R.string.conversation_start)).fetchSemanticsNodes().any {
                SemanticsProperties.Disabled !in
                    it.config
            }
        }
        compose.onNodeWithText(appString(R.string.conversation_start)).performClick()
        compose.waitForIdle()

        assertEquals(3L, (requests.single() as CallRequest.Practice).minutes)
    }

    /** At the instant the action takes Subscribe's box and nothing in the sheet moves. */
    @Test
    fun nothingMovesWhenTheLimitLifts() {
        show(refused(), practiceCall(limit = limitJson("free", clock.opening)))
        val title = compose.onAllNodesWithText(appString(R.string.conversation_practice))[1].getBoundsInRoot().top
        val action = top(appString(R.string.subscription_subscribe))
        val lengths = top(minutes(1))

        clock.passOpening()
        compose.waitUntil(
            LIFT_TIMEOUT,
        ) { compose.onAllNodesWithText(appString(R.string.conversation_start)).fetchSemanticsNodes().isNotEmpty() }

        assertEquals(action, top(appString(R.string.conversation_start)))
        assertEquals(lengths, top(minutes(1)))
        assertEquals(title, compose.onAllNodesWithText(appString(R.string.conversation_practice))[1].getBoundsInRoot().top)
    }

    private fun starting(
        answers: ArrayDeque<CallStart>,
        runs: GenerationSource,
    ) = callStarter(runs) { request ->
        requests += request
        answers.removeFirst()
    }
}

private const val LIFT_TIMEOUT = 10_000L

private fun limitJson(
    tier: String,
    availableAt: Instant,
) = """{"availableAt":"$availableAt","period":"rolling30Days","tier":"$tier"}"""

private fun practiceCall(
    limit: String = "null",
    minutes: String = "[1,2,3]",
    plusMinutes: String = "[5]",
): LanguagePracticeCall =
    ApiJson.decodeFromString(
        """
        {"character":{"name":"Lucía","role":"Waiter"},"defaultMinutes":3,"limit":$limit,"minutes":$minutes,"paused":false,"plusMinutes":$plusMinutes}
        """.trimIndent(),
    )
