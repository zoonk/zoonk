package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of the working code after the Solution, and of the learner's code shown again, once after an edit
 * since the last run and once after a run on their own input, written only on demand:
 * `./gradlew :core:lesson:testDebugUnitTest --tests '*CodeRunnerRevealScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class CodeRunnerRevealScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun editedSinceTheRun() = capture("code-runner-revealed-edited", changeInput = false)

    @Test
    fun ranOnOwnInput() = capture("code-runner-revealed-own-input", changeInput = true)

    @Test
    fun workingCode() = capture("code-runner-revealed-solution", changeInput = false, showYours = false)

    private fun capture(
        name: String,
        changeInput: Boolean,
        showYours: Boolean = true,
    ) {
        compose.revealAfterOwnRun(changeInput, showYours)
        val file = File(folder, "$name-phone.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
        println("Screenshot ${file.path}")
    }
}
