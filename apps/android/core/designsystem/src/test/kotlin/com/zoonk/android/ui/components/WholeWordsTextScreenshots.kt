package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.android.ui.theme.zoonkType
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** A title in a narrow column, as Today's aside is, at the default text, twice it and the largest scale a phone allows. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w390dp-h1600dp-xxhdpi")
class WholeWordsTextScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun defaultText() = capture("font100", 1f)

    @Test
    fun twiceTheText() = capture("font200", 2f)

    @Test
    fun largestText() = capture("font320", 3.2f)

    @Test
    fun largestTextDark() = capture("font320-dark", 3.2f, dark = true)

    private fun capture(
        suffix: String,
        scale: Float,
        dark: Boolean = false,
    ) {
        RuntimeEnvironment.setFontScale(scale)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.testTag("titles").width(COLUMN).padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                        PageTitleRow("Rest every Saturday?")
                        PageTitleRow("Statistics")
                        SectionHeader("Understanding everything")
                        WholeWordsText("Rest every Saturday?", MaterialTheme.zoonkType.compact.copy(fontWeight = FontWeight.SemiBold))
                        WholeWordsText("Rest every Saturday?", MaterialTheme.zoonkType.sheetTitle)
                    }
                }
            }
        }
        compose.waitForIdle()
        val file = File(folder, "android-whole-words-$suffix.png")
        file.parentFile?.mkdirs()
        writeRender(file, compose.onNodeWithTag("titles").captureRender().asAndroidBitmap())
    }
}

private val COLUMN = 260.dp
