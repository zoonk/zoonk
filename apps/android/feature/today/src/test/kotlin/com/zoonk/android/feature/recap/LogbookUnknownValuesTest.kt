package com.zoonk.android.feature.recap

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.WeeklyRecap
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LogbookUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aTurnaroundShowsWhatWentUpWhateverTheReason() {
        val shown = ShownWords(compose)

        fun words(recap: WeeklyRecap) = shown.of { Logbook(recap.copy(ready = true), "Ana", onClose = {}, onStart = {}, onCollection = {}) }

        val known = words(knownValue("WeeklyRecap.turnaround.reason"))
        assertEquals(known, words(unknownValue("WeeklyRecap.turnaround.reason")))
        assertEquals(known, words(unknownValue("WeeklyRecap.turnaround.state")))
    }
}
