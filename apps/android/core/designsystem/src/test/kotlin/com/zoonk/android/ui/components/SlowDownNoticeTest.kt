package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId

/**
 * The notice a short break shows says how long is left and counts it down, in minutes over a minute and in
 * seconds under one, until the learner can try again. TalkBack hears the wait it was first given until the wait
 * is over, and a device clock changed during the wait doesn't move the count.
 */
@RunWith(AndroidJUnit4::class)
class SlowDownNoticeTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val testClock by lazy { TestClock(rule.mainClock) }

    /** The device's clock: the test's, moved by [jump] as a learner changing their clock would. */
    private val clock by lazy {
        object : Clock() {
            var jump: Duration = Duration.ZERO

            override fun instant(): Instant = testClock.instant().plus(jump)

            override fun getZone(): ZoneId = testClock.zone

            override fun withZone(zone: ZoneId): Clock = this
        }
    }

    /** What the notice draws, read from the words it drew them from. */
    private var shown: String? = null

    private fun show(limit: Limit.SlowDown) {
        rule.setContent {
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme {
                    shown = limitWords(limit, LimitSubject.Messages).line
                    LimitNotice(limit, LimitSubject.Messages, onCreateAccount = {}, onSubscribe = {})
                }
            }
        }
    }

    private fun pass(seconds: Long) = rule.mainClock.advanceTimeBy(seconds * 1000)

    private fun shows(line: String) {
        rule.waitForIdle()
        assertEquals(line, shown)
    }

    private fun says(line: String) = rule.onNodeWithContentDescription(line).assertExists()

    @Test
    fun theWaitCountsDownUntilItCanBeTriedAgain() {
        show(Limit.SlowDown(90, testClock.start.plusSeconds(90)))
        val first = appPlural(R.plurals.limit_slow_down_minutes, 2, "2")

        shows(first)
        says(first)

        pass(30)
        shows(appPlural(R.plurals.limit_slow_down_minutes, 1, "1"))

        pass(1)
        shows(appPlural(R.plurals.limit_slow_down_seconds, 59, "59"))
        says(first)

        pass(59)
        shows(appString(R.string.limit_try_again_now))
        says(appString(R.string.limit_try_again_now))
    }

    @Test
    fun aClockChangedDuringTheWaitDoesNotMoveIt() {
        show(Limit.SlowDown(30, testClock.start.plusSeconds(30)))

        pass(10)
        clock.jump = Duration.ofMinutes(5)
        pass(1)

        shows(appPlural(R.plurals.limit_slow_down_seconds, 19, "19"))
    }

    @Test
    fun theLongestWaitStillCountsInMinutes() {
        show(Limit.SlowDown(Int.MAX_VALUE, testClock.start.plusSeconds(Int.MAX_VALUE.toLong())))

        shows(appPlural(R.plurals.limit_slow_down_minutes, 35_791_395, formatNumber(35_791_395.0, appLocale())))
    }
}
