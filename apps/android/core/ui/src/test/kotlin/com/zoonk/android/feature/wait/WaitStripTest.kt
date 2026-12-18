package com.zoonk.android.feature.wait

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.StepState
import com.zoonk.android.data.StepTimes
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PathGoal
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class WaitStripTest {
    @get:Rule
    val rule = createComposeRule()

    @Test
    fun aPlanPastItsEstimateNoLongerPromisesAMinuteLeft() {
        val started = System.currentTimeMillis() - 3 * 60_000L
        // Its run is still on its longest step, well past the plan's usual time.
        val run =
            GenerationRun(
                status = GenerationRun.Status.Following,
                steps = mapOf("understandGoal" to StepState.Completed, "buildSkillGraph" to StepState.Started),
                stepTimes = mapOf("understandGoal" to StepTimes(started, started), "buildSkillGraph" to StepTimes(started)),
                clockOffsetMillis = 0,
            )
        rule.setContent { ZoonkTheme { SetupStrip(SetupWait.Plan(notice = false), PathGoal.Kind.LEARN, run) } }

        rule.onNodeWithText(appString(R.string.onboarding_reveal_building_title)).assertExists()
        rule.onNodeWithText(appString(R.string.wait_about_time, ""), substring = true).assertDoesNotExist()
    }
}
