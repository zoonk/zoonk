package com.zoonk.android.feature.certificates

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

// Checks the caption main writes, word for word, so it reads the English on purpose (and Polish where it says so).
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en")
class CertificateCaptionTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun captions(vararg minutes: Long?): List<String> {
        var captions = emptyList<String>()
        rule.setContent { captions = minutes.map { ownedCertificate(minutes = it).caption() } }
        rule.waitForIdle()
        return captions
    }

    @Test
    fun studyTimeReadsAsMainSaysIt() {
        val lessons = "I just finished Python on Zoonk: 12 lessons"

        assertEquals(
            listOf(
                "$lessons.",
                "$lessons.",
                "$lessons and about 1 minute of study.",
                "$lessons and about 45 minutes of study.",
                "$lessons and about 59 minutes of study.",
                "$lessons and about 1 hour of study.",
                "$lessons and about 1 hour of study.",
                "$lessons and about 2 hours of study.",
            ),
            captions(null, 0, 1, 45, 59, 60, 89, 90),
        )
    }
}
