package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.goalNextJson
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.Today
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.datetime.TimeZone
import kotlinx.datetime.atStartOfDayIn
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds

/** Today left open while something it shows is written. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class TodayWaitTest {
    @get:Rule
    val rule = createComposeRule()

    private lateinit var api: FakeTodayApi

    private fun show(today: Today) {
        api = FakeTodayApi(listOf(today))
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val dayStart =
            today.week.today
                .atStartOfDayIn(TimeZone.UTC)
                .toEpochMilliseconds()
        val store = TodayStore(api, cache, scope, { "UTC" }, now = { dayStart + rule.mainClock.currentTime })
        runBlocking(Dispatchers.Main.immediate) { store.today.refresh() }
        val viewModel = todayViewModel(cache, store)
        val skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        rule.setContent {
            ZoonkTheme {
                val shown by store.today.collectShown()
                TodayGoalPage(
                    shown.value as? TodayRead.Day ?: return@ZoonkTheme,
                    store.today,
                    switching = false,
                    viewModel,
                    skips,
                    rememberAppNavigator(),
                    PaddingValues(),
                    BuddyLook(),
                    buddyName = "Zu",
                    AppSnackbars(),
                    store::refreshIfChanged,
                    store::refreshIfLessonsMoved,
                    openStep = {},
                )
            }
        }
        rule.waitForIdle()
    }

    @Test
    fun aLessonBeingWrittenAsksItsReadinessAndReadsTodayAgainOnceItsWritingStopped() {
        val lesson = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5102")
        show(todayResponse("mid-block", "next" to goalNextJson("lesson-being-written")))
        val answer = { status: LessonReadiness.Status ->
            LessonReadiness(
                alternative = null,
                generationId = null,
                kind = LessonReadiness.Kind.LESSON,
                setAside = false,
                status = status,
            )
        }
        api.readiness[lesson] = mutableListOf({ answer(LessonReadiness.Status.GENERATING) }, { answer(LessonReadiness.Status.FAILED) })

        rule.mainClock.advanceTimeBy(6.seconds.inWholeMilliseconds)
        assertEquals(listOf(lesson), api.readinessAsked)
        assertEquals(1, api.reads)

        rule.mainClock.advanceTimeBy(5.seconds.inWholeMilliseconds)
        rule.waitForIdle()
        assertEquals(2, api.reads)
    }

    @Test
    fun gettingLessonsAfterThreeFailedReadsResumesPollingEvenWhenTheWriterIsStillAlive() {
        show(todayResponse("preparing", "next" to goalNextJson("preparing-writing")))
        api.changed = true
        api.offline = true
        rule.mainClock.advanceTimeBy(16.seconds.inWholeMilliseconds)
        val retry = rule.onNodeWithText(appString(R.string.today_get_lessons))
        retry.assertExists()

        api.offline = false
        retry.performClick()
        rule.waitForIdle()
        retry.assertDoesNotExist()
        val checks = api.asked.size
        rule.mainClock.advanceTimeBy(6.seconds.inWholeMilliseconds)
        assertTrue(api.asked.size > checks)
    }

    @Test
    fun aSlowOutlineKeepsPollingUntilTodayOffersToGetTheLessonsAgain() {
        show(todayResponse("preparing", "next" to goalNextJson("preparing-writing")))
        rule.mainClock.advanceTimeBy(16.minutes.inWholeMilliseconds)
        rule.onNodeWithText(appString(R.string.today_next_preparing)).assertExists()
        rule.onNodeWithText(appString(R.string.today_get_lessons)).assertDoesNotExist()
        assertTrue(api.asked.size > 180)

        api.answers = listOf(todayResponse("preparing"))
        api.changed = true
        rule.mainClock.advanceTimeBy(6.seconds.inWholeMilliseconds)
        rule.onNodeWithText(appString(R.string.today_next_lessons)).assertExists()
        rule.onNodeWithText(appString(R.string.today_get_lessons)).assertExists()
        val asks = api.asked.size

        rule.mainClock.advanceTimeBy(10.seconds.inWholeMilliseconds)
        assertEquals(asks, api.asked.size)
    }
}
