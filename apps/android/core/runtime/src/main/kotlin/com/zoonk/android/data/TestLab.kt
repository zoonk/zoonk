package com.zoonk.android.data

import android.content.Context
import android.os.Build
import android.provider.Settings
import com.zoonk.android.runtime.BuildConfig

/**
 * A release build on a device no learner studies on: Google Play's pre-launch robots, which run each upload
 * on Firebase Test Lab, or an emulator. A store's human reviewer uses a phone of their own, so stays a learner.
 */
fun Context.isAutomatedTestDevice(): Boolean =
    !BuildConfig.DEBUG &&
        isAutomatedTestDevice(
            testLabSetting = Settings.System.getString(contentResolver, "firebase.test.lab"),
            hardware = Build.HARDWARE,
            abis = Build.SUPPORTED_ABIS.asList(),
            chromebook = packageManager.hasSystemFeature("org.chromium.arc"),
        )

/**
 * Test Lab documents [testLabSetting], but Play's virtual "OnePlus8Pro" leaves it unset. It lists x86 first, as
 * no phone does and an Intel Chromebook does. Play's Pixel robots are Android Emulator images, whose hardware is
 * ranchu (goldfish before it).
 */
internal fun isAutomatedTestDevice(
    testLabSetting: String?,
    hardware: String,
    abis: List<String>,
    chromebook: Boolean,
): Boolean =
    testLabSetting == "true" ||
        hardware in EMULATOR_HARDWARE ||
        (!chromebook && abis.firstOrNull()?.startsWith("x86") == true)

private val EMULATOR_HARDWARE = setOf("ranchu", "goldfish")

/** Tells the API a pre-launch robot sent the request, so its goals copy a plan already built and its account stays out of stats. */
internal const val AUTOMATED_TEST_HEADER = "Zoonk-Automated-Test"

internal const val AUTOMATED_TEST_HEADER_VALUE = "firebase-test-lab"
