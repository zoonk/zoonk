package com.zoonk.android.ui.components

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h900dp")
class SuggestionTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    /** Review renders, written only with `-Pzoonk.shots=<folder>`. No goldens. */
    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun renders() {
        val folder = System.getProperty("zoonk.shots").orEmpty()
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        var dark by mutableStateOf(false)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Suggestion("Plan suggestion", "Your time covers 80% of the exam by Nov 7", SuggestionLayout.Line) {}
                        Suggestion(
                            "Plan suggestion",
                            "Daily time changed to 1 hr.",
                            SuggestionLayout.Line,
                            mark = SuggestionMark.Done,
                            answered = true,
                            lineAction = { SuggestionAction("Undo", onClick = {}) },
                        ) {}
                        Suggestion("Paused", "Paused", SuggestionLayout.Panel, mark = SuggestionMark.Symbol(R.drawable.ic_pause)) {
                            SuggestionHeader("Learn Python is paused")
                            SuggestionDescription("Nothing is planned until you resume it.")
                            SuggestionActions {
                                SuggestionAction("Resume", onClick = {})
                                SuggestionAction("Adjust plan", onClick = {}, secondary = true)
                            }
                        }
                    }
                }
            }
        }
        listOf(false, true).forEach {
            dark = it
            compose.waitForIdle()
            write(File(folder, if (it) "suggestion-dark.png" else "suggestion.png"), compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aLinesActionsGoUnderItsWordsTogether() {
        compose.setContent {
            ZoonkTheme {
                Suggestion(
                    "Plan suggestion",
                    "You finished your plan",
                    SuggestionLayout.Line,
                    lineAction = {
                        SuggestionAction("Get your certificate", onClick = {})
                        SuggestionOpen()
                    },
                ) {}
            }
        }
        val words = compose.onNodeWithText("You finished your plan", useUnmergedTree = true).getUnclippedBoundsInRoot()
        val certificate = compose.onNodeWithText("Get your certificate").getUnclippedBoundsInRoot()
        val view = compose.onNodeWithText(appString(R.string.suggestion_view)).getUnclippedBoundsInRoot()

        assertTrue("under: $words, $certificate", certificate.top >= words.bottom)
        assertEquals("one row: $certificate, $view", certificate.top, view.top)
        assertEquals("from the words' start: $words, $certificate", words.left, certificate.left)
    }

    private fun write(
        file: File,
        bitmap: Bitmap,
    ) {
        file.parentFile?.mkdirs()
        writeRender(file, bitmap)
    }
}
