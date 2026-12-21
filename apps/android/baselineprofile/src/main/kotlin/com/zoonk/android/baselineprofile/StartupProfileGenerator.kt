package com.zoonk.android.baselineprofile

import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.Until
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Records the code a launch runs up to Today's first screen, which Play compiles ahead of time at install and R8
 * puts first in the APK's dex, so a low-end phone's first frame doesn't run in the interpreter.
 */
@RunWith(AndroidJUnit4::class)
class StartupProfileGenerator {
    @get:Rule
    val rule = BaselineProfileRule()

    @Test
    fun startup() =
        rule.collect(packageName = "com.zoonk", includeInStartupProfile = true) {
            pressHome()
            startActivityAndWait()
            // A fresh install opens on a visitor's Today, whose goal box is the screen's one text field.
            check(device.wait(Until.hasObject(By.clazz("android.widget.EditText")), TODAY_TIMEOUT_MS)) { "Today never showed" }
            device.findObject(By.scrollable(true))?.fling(Direction.DOWN)
            device.waitForIdle()
        }
}

private const val TODAY_TIMEOUT_MS = 30_000L
