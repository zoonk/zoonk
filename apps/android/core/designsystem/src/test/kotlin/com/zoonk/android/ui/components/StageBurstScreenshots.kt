package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkMotion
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
 * A level's stage with its burst at its widest, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*StageBurstScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StageBurstScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phone() = capture("stage-burst-phone", dark = false)

    @Test
    @Config(qualifiers = "w390dp-h844dp-night-xxhdpi")
    fun phoneDark() = capture("stage-burst-phone-dark", dark = true)

    private fun capture(
        name: String,
        dark: Boolean,
    ) {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Stage {
                        StageObject(burst = true) {
                            LevelBelt(Belt.Yellow, 3, Modifier.widthIn(max = 300.dp).fillMaxWidth(), marked = true)
                        }
                        StageTitle("Level 3")
                    }
                }
            }
        }
        compose.mainClock.advanceTimeBy((ZoonkMotion.BEAT_MILLIS + WIDEST_MILLIS).toLong())
        val bitmap = compose.onAllNodes(isRoot())[0].captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
    }

    private companion object {
        const val WIDEST_MILLIS = 375
    }
}
