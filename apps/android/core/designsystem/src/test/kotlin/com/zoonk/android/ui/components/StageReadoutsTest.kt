package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * A story end's readouts, whose figures differ in height (a number, a row of marks, a badge), keep their words on one line.
 * Each case also writes its picture when asked:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*StageReadoutsTest*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StageReadoutsTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun aNumberAndMarksOnAPhone() = labelsShareALine("stage-readouts-two", listOf(POINTS, ANSWERS))

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun threeCrowdedOnAPhone() = labelsShareALine("stage-readouts-three", listOf(POINTS, ANSWERS, BADGE))

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun aTimeBesideMarksOnAPhone() = labelsShareALine("stage-readouts-time", listOf(POINTS, ANSWERS, TIME))

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi", fontScale = 2f)
    fun twoAtTwiceTheFontSize() = labelsShareALine("stage-readouts-two-font200", listOf(POINTS, ANSWERS))

    @Test
    @Config(qualifiers = "w900dp-h900dp-xhdpi")
    fun threeOnAWideScreen() = labelsShareALine("stage-readouts-wide", listOf(POINTS, ANSWERS, BADGE))

    private fun labelsShareALine(
        name: String,
        readouts: List<String>,
    ) {
        compose.setContent {
            ZoonkTheme {
                Surface {
                    Stage {
                        StageReadouts(readouts.size) { readouts.forEach { Readout(it) } }
                    }
                }
            }
        }
        compose.waitForIdle()
        if (folder.isNotEmpty()) {
            val bitmap = compose.onAllNodes(isRoot())[0].captureRender().asAndroidBitmap()
            writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
        }
        val tops = readouts.map { compose.onNodeWithText(it, useUnmergedTree = true).getUnclippedBoundsInRoot().top }
        tops.drop(1).forEach { top -> assertEquals("labels of $readouts start at $tops", tops.first().value, top.value, 0.5f) }
    }

    @Composable
    private fun Readout(label: String) {
        StageReadout(label) {
            when (label) {
                POINTS -> BrainPowerCount(POINTS_EARNED)
                ANSWERS -> AnswerMarks(List(MARKS) { if (it < RIGHT) AnswerMark.Right else AnswerMark.Wrong })
                BADGE -> Box(Modifier.size(44.dp).background(MaterialTheme.colorScheme.tertiaryContainer, CircleShape))
                else -> Readout("12 min", style = stageFigure())
            }
        }
    }

    private companion object {
        const val POINTS = "Brain power"
        const val ANSWERS = "6 of 8 right"
        const val BADGE = "Badge"
        const val TIME = "Time"
        const val POINTS_EARNED = 120L
        const val MARKS = 8
        const val RIGHT = 6
    }
}
