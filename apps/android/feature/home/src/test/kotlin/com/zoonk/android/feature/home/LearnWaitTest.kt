package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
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
import com.zoonk.android.feature.session.learnResponse
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Learn
import com.zoonk.api.models.LessonReadiness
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

/** Learn left open while something it shows is written. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class LearnWaitTest {
    @get:Rule
    val rule = createComposeRule()

    private lateinit var api: FakeLearnApi

    private fun show(learn: Learn) {
        api = FakeLearnApi(listOf(learn))
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val dayStart =
            learn.week.today
                .atStartOfDayIn(TimeZone.UTC)
                .toEpochMilliseconds()
        val store = LearnStore(api, cache, scope, { "UTC" }, now = { dayStart + rule.mainClock.currentTime })
        runBlocking(Dispatchers.Main.immediate) { store.learn.refresh() }
        val viewModel = learnViewModel(cache, store)
        val skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        rule.setContent {
            ZoonkTheme {
                val shown by store.learn.collectShown()
                LearnGoalPage(
                    shown.value as? LearnRead.Day ?: return@ZoonkTheme,
                    store.learn,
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
    fun aLessonBeingWrittenAsksItsReadinessAndReadsLearnAgainOnceItsWritingStopped() {
        val lesson = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f6001")
        show(learnResponse("lesson-being-written"))
        val answer = { status: LessonReadiness.Status ->
            LessonReadiness(
                alternative = null,
                generationId = null,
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
        show(learnResponse("lessons-being-outlined"))
        api.changed = true
        api.offline = true
        rule.mainClock.advanceTimeBy(16.seconds.inWholeMilliseconds)
        val retry = rule.onNodeWithText(appString(R.string.learn_get_lessons))
        retry.assertExists()

        api.offline = false
        retry.performClick()
        rule.waitForIdle()
        retry.assertIsNotEnabled()
        val checks = api.asked.size
        rule.mainClock.advanceTimeBy(6.seconds.inWholeMilliseconds)
        assertTrue(api.asked.size > checks)
    }

    @Test
    fun aSlowOutlineKeepsPollingUntilLearnOffersToGetTheLessonsAgain() {
        show(learnResponse("lessons-being-outlined"))
        rule.mainClock.advanceTimeBy(16.minutes.inWholeMilliseconds)
        rule.onNodeWithText(appString(R.string.learn_next_preparing)).assertExists()
        rule.onNodeWithText(appString(R.string.learn_get_lessons)).assertIsNotEnabled()
        assertTrue(api.asked.size > 180)

        api.answers = listOf(learnResponse("lessons-not-outlined"))
        api.changed = true
        rule.mainClock.advanceTimeBy(6.seconds.inWholeMilliseconds)
        rule.onNodeWithText(appString(R.string.learn_next_preparing)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.learn_get_lessons)).assertIsEnabled()
        val asks = api.asked.size

        rule.mainClock.advanceTimeBy(10.seconds.inWholeMilliseconds)
        assertEquals(asks, api.asked.size)
    }
}
