package com.zoonk.android.feature.today

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.WeeklyRecap
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class TodayWeekUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aTurnaroundShowsWhatWentUpWhateverTheReason() {
        val shown = ShownWords(compose)

        val week = todayResponse("mid-block").week

        fun words(recap: WeeklyRecap) = shown.of { TodayWeek(week, LoadState.Loaded(recap), onCollection = {}, onRetry = {}) }

        val known = words(knownValue("WeeklyRecap.turnaround.reason"))
        assertEquals(known, words(unknownValue("WeeklyRecap.turnaround.reason")))
        assertEquals(known, words(unknownValue("WeeklyRecap.turnaround.state")))
    }
}
