package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * A story's end titles in German, whose long words have least room at the largest text, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*StageTitleScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StageTitleScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "de-w360dp-h1600dp-xxhdpi", fontScale = 2f)
    fun germanAtTwiceTheFontSize() = capture("stage-titles-de-font200")

    @Test
    @Config(qualifiers = "de-w320dp-h1600dp-xhdpi", fontScale = 2f)
    fun germanOnASmallPhoneAtTwiceTheFontSize() = capture("stage-titles-de-small-font200")

    private fun capture(name: String) {
        compose.setContent {
            ZoonkTheme {
                Surface {
                    Column {
                        TITLES.forEach { title -> Stage(Modifier.height(STAGE_HEIGHT)) { StageTitle(title) } }
                    }
                }
            }
        }
        val bitmap = compose.onAllNodes(isRoot())[0].captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
    }

    private companion object {
        val STAGE_HEIGHT = 360.dp
        val TITLES =
            listOf("Wiederholung abgeschlossen", "Heutige Missionen abgeschlossen", "Übung abgeschlossen", "3 Missionen abgeschlossen")
    }
}
