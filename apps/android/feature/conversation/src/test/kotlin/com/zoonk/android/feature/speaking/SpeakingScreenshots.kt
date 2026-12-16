package com.zoonk.android.feature.speaking

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.SpeakingPaperTaskLastTry
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of a speaking paper with its first task open: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class SpeakingScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun openTaskPhone() = capture("speaking-task-phone")

    @Test
    fun openTaskPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("speaking-task-phone-font200")
    }

    @Test
    fun openTaskWhilePaused() = capture("speaking-task-paused-phone", paused = true)

    private fun capture(
        name: String,
        paused: Boolean = false,
    ) {
        val paper =
            if (paused) {
                val first = speakingPaper("callsPaused")
                val last = SpeakingPaperTaskLastTry(1, UUID.randomUUID(), 1, 2)
                first.copy(tasks = first.tasks.map { if (it.key == "1") it.copy(lastTry = last) else it })
            } else {
                speakingPaper()
            }
        val goal = UUID.randomUUID()
        compose.setContent {
            ZoonkTheme {
                Surface {
                    Column(Modifier.padding(horizontal = LIST_ITEM_INSET)) {
                        SpeakingPaperSection(
                            paper = paper,
                            goalId = goal,
                            openTask = "1",
                            open = {},
                            openWeb = {},
                        )
                    }
                }
            }
        }
        compose.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
    }
}
