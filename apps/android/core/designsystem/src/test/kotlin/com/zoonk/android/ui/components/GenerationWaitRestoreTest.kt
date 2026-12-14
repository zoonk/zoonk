package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.StepState
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.shadows.ShadowSystemClock
import java.time.Duration

@RunWith(AndroidJUnit4::class)
class GenerationWaitRestoreTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aWritingLessonKeepsItsProgressAcrossRecreation() {
        val restoration = StateRestorationTester(rule)
        val run =
            GenerationRun(
                status = GenerationRun.Status.Following,
                steps = mapOf("planLesson" to StepState.Completed, "writeLesson" to StepState.Started),
            )
        restoration.setContent { ZoonkTheme { GenerationWait(GenerationKind.Lesson, run, onRetry = null) } }
        val progress = SemanticsProperties.ProgressBarRangeInfo

        fun shown() =
            rule
                .onNode(SemanticsMatcher.keyIsDefined(progress))
                .fetchSemanticsNode()
                .config[progress]
                .current
        val start = shown()
        ShadowSystemClock.advanceBy(Duration.ofSeconds(12))
        rule.mainClock.advanceTimeBy(2000)
        val before = shown()
        assertTrue("bar stayed at $start", before > start)
        rule.waitForIdle()
        restoration.emulateSavedInstanceStateRestore()
        val restored = shown()
        assertTrue("bar went from $before to $restored", restored >= before)
        ShadowSystemClock.advanceBy(Duration.ofSeconds(16))
        rule.mainClock.advanceTimeBy(2000)
        assertTrue("bar stopped at $restored", shown() > restored)
    }
}
