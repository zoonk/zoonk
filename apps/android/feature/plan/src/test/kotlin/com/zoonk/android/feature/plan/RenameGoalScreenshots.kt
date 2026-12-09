package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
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
 * Review screenshots of the rename dialog a few characters under the name's limit and at it, written only on demand:
 * `./gradlew :feature:plan:testDebugUnitTest --tests '*RenameGoalScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class RenameGoalScreenshots {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = PHONE)
    fun nearLimit() = capture("rename-goal-near-limit-phone", MAX_GOAL_NAME_LENGTH - 10)

    @Test
    @Config(qualifiers = PHONE)
    fun atLimit() = capture("rename-goal-at-limit-phone", MAX_GOAL_NAME_LENGTH)

    private fun capture(
        name: String,
        length: Int,
    ) {
        compose.setContent {
            ZoonkTheme {
                RenameGoalDialog(NAME.repeat(4).take(length), RenameDialog(), GoalRename(RenameDialog(), {}, {}, {}))
            }
        }
        compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.onNode(isDialog()).captureRender().asAndroidBitmap())
    }
}

private const val NAME = "Read graphic novels in Italian without a dictionary by summer "
private const val PHONE = "w411dp-h891dp-xxhdpi"
