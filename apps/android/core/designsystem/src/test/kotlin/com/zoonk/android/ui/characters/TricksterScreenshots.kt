package com.zoonk.android.ui.characters

import androidx.activity.ComponentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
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
 * Review screenshots of the Trickster's shield and his acts frame by frame, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*TricksterScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TricksterScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w900dp-h1400dp-xhdpi")
    fun light() = capture("trickster-light", dark = false)

    @Test
    @Config(qualifiers = "w900dp-h1400dp-night-xhdpi")
    fun dark() = capture("trickster-dark", dark = true)

    private fun capture(
        name: String,
        dark: Boolean,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface(Modifier.testTag(SHOT)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Strip("Still: sly, one crack, two cracks, smug, defeated, won") {
                            Still(TricksterExpression.Sly, cracks = 0)
                            Still(TricksterExpression.Sly, cracks = 1)
                            Still(TricksterExpression.Sly, cracks = 2)
                            Still(TricksterExpression.Smug, cracks = 2)
                            Still(TricksterExpression.Defeated, cracks = 2)
                            TricksterArt(Modifier.size(SIZE), won = true, cracks = 2)
                        }
                        FRAMES.forEach { (act, from, frames) ->
                            Strip("$act from ${from.name.lowercase()}, frames ${frames.joinToString(", ") { it.toInt().toString() }}") {
                                frames.forEach { Frame(act, from, it) }
                            }
                        }
                    }
                }
            }
        }
        compose.waitForIdle()

        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onNodeWithTag(SHOT).captureRender().asAndroidBitmap())
        println("Screenshot ${file.path}")
    }

    @Composable
    private fun Strip(
        title: String,
        content: @Composable () -> Unit,
    ) {
        Column {
            Text(title, style = MaterialTheme.typography.bodySmall)
            Row(verticalAlignment = Alignment.Bottom) { content() }
        }
    }

    @Composable
    private fun Still(
        expression: TricksterExpression,
        cracks: Int,
    ) {
        Canvas(Modifier.size(SIZE)) { drawCharacter(TricksterDrawing(cracks), expression) }
    }

    @Composable
    private fun Frame(
        act: TricksterAct,
        from: TricksterExpression,
        frame: Float,
    ) {
        Canvas(Modifier.size(SIZE)) { drawAct(TricksterDrawing(cracks = 1), Playing(TricksterActs.act(act), from), frame) }
    }

    private companion object {
        const val SHOT = "shot"
        val SIZE = 120.dp
        val FRAMES =
            listOf(
                Triple(TricksterAct.Flinch, TricksterExpression.Smug, listOf(0f, 1f, 2f, 3f, 4f, 5f, 7f)),
                Triple(TricksterAct.Flinch, TricksterExpression.Smug, listOf(9f, 11f, 13f, 15f, 18f)),
                Triple(TricksterAct.Triumph, TricksterExpression.Sly, listOf(0f, 4f, 8f, 12f, 16f, 22f, 30f)),
                Triple(TricksterAct.Defeat, TricksterExpression.Sly, listOf(0f, 2f, 4f, 9f, 13f, 19f, 42f)),
                Triple(TricksterAct.Smug, TricksterExpression.Sly, listOf(0f, 3f, 6f, 9f, 12f, 22f)),
            )
    }
}
