package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.unfoldBook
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
 * A story's stage on an open book, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*StageBookScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StageBookScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w841dp-h701dp-xhdpi")
    fun openBook() = capture("stage-book")

    @Test
    @Config(qualifiers = "w841dp-h701dp-xhdpi", fontScale = 2f)
    fun openBookLargeText() = capture("stage-book-font200")

    private fun capture(name: String) {
        compose.setContent {
            CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState()) {
                ZoonkTheme {
                    TaskScaffold(
                        onClose = {},
                        title = { StepDots(3, 0) },
                        bottomBar = { TaskActions { main -> Button(onClick = {}, modifier = main) { Text("Continue") } } },
                    ) { padding ->
                        Stage(Modifier.padding(padding)) {
                            StageObject { Box(Modifier.size(180.dp).background(MaterialTheme.colorScheme.tertiary, CircleShape)) }
                            StageTitle("Practice complete")
                            StageReadouts {
                                StageReadout("right") { Text("0 of 5", style = stageFigure()) }
                                StageReadout("time") { Text("1 min", style = stageFigure()) }
                            }
                            StageText("Three mistakes fixed for good.")
                        }
                    }
                }
            }
        }
        compose.unfoldBook(folds)
        val bitmap =
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
    }
}
