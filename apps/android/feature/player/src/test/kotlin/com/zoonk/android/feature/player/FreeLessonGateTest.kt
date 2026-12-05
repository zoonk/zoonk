package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.onNodeSaying
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** E 13.15: once the next free lesson opens, the gate offers it while still open, and only the learner's tap spends it. */
@RunWith(AndroidJUnit4::class)
class FreeLessonGateTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun waitForReady() =
        rule.waitUntil(10_000) { rule.onAllNodesWithText(appString(R.string.limit_lesson_ready)).fetchSemanticsNodes().isNotEmpty() }

    @Test
    fun theGateScreenOffersTheLessonOnceItOpensAndNeverStartsItByItself() {
        var starts = 0
        val refusal = LessonRefusal.Limited(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, clock.opening))
        rule.setContent {
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme {
                    LessonFrame(
                        title = "Lesson",
                        onClose = {},
                        bottomBar = lessonAccessBar(refusal, onRetry = { starts++ }, exits = EXITS),
                    ) {
                        LessonAccessScreen(refusal, onRetry = { starts++ })
                    }
                }
            }
        }

        rule.onNodeSaying(appString(R.string.limit_lessons_free)).assertExists()
        rule.onNodeWithText(appString(R.string.player_start_the_lesson)).assertDoesNotExist()
        val title = rule.onNodeSaying(appString(R.string.limit_lessons_free)).getBoundsInRoot().top

        clock.passOpening()
        waitForReady()
        // The gate sits at the top of its page, so its icon and title stay where they were.
        assertEquals(title, rule.onNodeWithText(appString(R.string.limit_lesson_ready)).getBoundsInRoot().top)
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        assertEquals(0, starts)

        rule.onNodeWithText(appString(R.string.player_start_the_lesson)).performClick()
        assertEquals(1, starts)
    }

    private val clock by lazy { TestClock(rule.mainClock) }

    private fun showNoticeInPlace(onRetry: () -> Unit = {}) {
        val writing = LessonWriting.Refused(LessonRefusal.Limited(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, clock.opening)))
        rule.setContent {
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme {
                    Column {
                        LessonNotWrittenNotice(writing, onRetry = onRetry, onOpen = {})
                        Text(BELOW)
                    }
                }
            }
        }
    }

    /** As main: Start takes Subscribe's box once the lesson opens, Subscribe goes, and nothing under the notice moves. */
    /** On the narrowest phone, in Spanish (the longest words), Start takes Subscribe's box whole. */
    /** Once a cap's day comes while its notice shows, the notice is the one sentence "You can try again now.". */
    /** E 13.17: a map whose lessons don't fit has its own words, never "You've used your free lessons". */
}

private val EXITS =
    object : LessonPlayerExits {
        override fun close() = Unit

        override fun open(route: AppRoute) = Unit

        override fun replace(route: AppRoute) = Unit
    }
