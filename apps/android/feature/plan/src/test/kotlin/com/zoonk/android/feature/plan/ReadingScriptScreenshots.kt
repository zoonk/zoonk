package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.ScriptChoice
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Adjust plan for a Serbian goal, whose language is read in Cyrillic or Latin letters, written only on demand:
 * `./gradlew :feature:plan:testDebugUnitTest --tests '*ReadingScriptScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ReadingScriptScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phone() = capture("plan-editor-serbian-phone")

    @Test
    @Config(qualifiers = "w411dp-h1600dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("plan-editor-serbian-phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneLatin() = capture("plan-editor-serbian-latin-phone", script = ReadingScript.LATN)

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-editor-serbian-phone-font200")
    }

    @Test
    @Config(qualifiers = "w400dp-h1600dp-xxhdpi")
    fun panel() = capture("plan-editor-serbian-panel", panel = true)

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        panel: Boolean = false,
        script: ReadingScript = ReadingScript.CYRL,
    ) {
        val summary = learnerSummary(kind = "language", title = "Serbian")
        val goal =
            summary.goals.first().copy(
                targetLanguage = "sr",
                readingScript = script,
                scriptChoices =
                    listOf(
                        ScriptChoice(ReadingScript.CYRL, "Cyrillic", "Здраво"),
                        ScriptChoice(ReadingScript.LATN, "Latin", "Zdravo"),
                    ),
            )
        val page = PlanPageState(goal, plan(), summary.copy(goals = listOf(goal)))
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) {
                        PlanEditorBody(page.editorState(), PlanEdits(), onClose = if (panel) ({}) else null)
                    }
                }
            }
        }
        compose.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender(scenario = name).asAndroidBitmap())
    }
}
