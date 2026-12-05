package com.zoonk.android.feature.session

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.ui.components.SnackbarHost
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class StudyBlockSkipWindowTest {
    @get:Rule
    val compose = createEmptyComposeRule()
    private val scope = MainScope()
    private lateinit var scenario: ActivityScenario<BlockSkipTestActivity>
    private val message get() = RuntimeEnvironment.getApplication().getString(R.string.today_save_failed)

    @Before
    fun open() {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = BlockSkipTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        BlockSkipWindow.app = AppContainer.preview(application)
        BlockSkipWindow.ask = HeldBlockSkip(scope)
        BlockSkipWindow.visible.value = true
        scenario = ActivityScenario.launch(BlockSkipTestActivity::class.java)
        compose.runOnIdle { BlockSkipWindow.ask.submit() }
        compose.waitForIdle()
    }

    @After
    fun close() {
        scenario.close()
        scope.cancel()
    }

    @Test
    fun aFailureShowsInTheWindowThatReplacesTheOneThatAsked() {
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        compose.waitForIdle()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        compose.runOnIdle { BlockSkipWindow.ask.fail() }

        compose.onNodeWithText(message).assertExists()
    }

    @Test
    fun aFailureThatLandsAfterLeavingDoesNotShowOnReturn() {
        compose.runOnIdle { BlockSkipWindow.visible.value = false }
        compose.waitForIdle()
        compose.runOnIdle { BlockSkipWindow.ask.fail() }
        compose.waitForIdle()
        compose.runOnIdle { BlockSkipWindow.visible.value = true }

        compose.onNodeWithText(message).assertDoesNotExist()
    }
}

private object BlockSkipWindow {
    lateinit var app: AppContainer
    lateinit var ask: HeldBlockSkip
    val visible = mutableStateOf(true)
}

class BlockSkipTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val snackbars = rememberWindowSnackbars(BlockSkipWindow.app)
                Box {
                    if (BlockSkipWindow.visible.value) {
                        StudyBlockSkipVisit(BlockSkipWindow.ask.model, BlockSkipWindow.app.snackbars)
                    }
                    SnackbarHost(snackbars, Modifier.align(Alignment.BottomCenter))
                }
            }
        }
    }
}
