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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.color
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
 * Review screenshots of every buddy in every act, frame by frame, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*BuddyScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class BuddyScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w1000dp-h2600dp-xhdpi")
    fun light() = capture("buddy-light", dark = false)

    @Test
    @Config(qualifiers = "w1000dp-h2600dp-night-xhdpi")
    fun dark() = capture("buddy-dark", dark = true)

    private fun capture(
        name: String,
        dark: Boolean,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface(Modifier.testTag(SHOT)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        BuddyKind.entries.forEach { kind ->
                            ACTS.forEach { (act, from) ->
                                val frames = FRAME_SAMPLES.map { it * BuddyActs.act(act).frames }
                                Strip("${kind.name} ${act.name.lowercase()}") {
                                    frames.forEach { Frame(BuddyLook(kind, belt = Belt.Orange, energy = 70.0), act, from, it) }
                                }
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
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.size(width = 120.dp, height = 16.dp), style = MaterialTheme.typography.bodySmall)
            content()
        }
    }

    @Composable
    private fun Frame(
        look: BuddyLook,
        act: BuddyAct,
        from: BuddyExpression,
        frame: Float,
    ) {
        val belt: Color = look.belt.color
        Canvas(Modifier.size(SIZE)) { drawAct(BuddyDrawing(look, BuddyCrop.Whole, belt), Playing(BuddyActs.act(act), from), frame) }
    }

    private companion object {
        const val SHOT = "shot"
        val SIZE = 72.dp
        val FRAME_SAMPLES = listOf(0f, 0.1f, 0.2f, 0.3f, 0.4f, 0.5f, 0.6f, 0.75f, 1f)
        val ACTS =
            listOf(
                BuddyAct.Blink to BuddyExpression.Happy,
                BuddyAct.Glance to BuddyExpression.Happy,
                BuddyAct.Smile to BuddyExpression.Neutral,
                BuddyAct.Cheer to BuddyExpression.Happy,
                BuddyAct.Surprise to BuddyExpression.Neutral,
                BuddyAct.Proud to BuddyExpression.Happy,
            )
    }
}
