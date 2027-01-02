package com.zoonk.android.data

import org.junit.Assert.assertEquals
import org.junit.Test

class TestLabTest {
    @Test
    fun onlyPlayRobotsAndEmulatorsAreAutomatedTestDevices() {
        val arm = listOf("arm64-v8a", "armeabi-v7a", "armeabi")
        val x86 = listOf("x86_64", "x86") + arm
        val devices =
            mapOf(
                "Play's OnePlus8Pro" to isAutomatedTestDevice(null, "qcom", x86, chromebook = false),
                "Play's Pixel emulator" to isAutomatedTestDevice(null, "ranchu", listOf("arm64-v8a"), chromebook = false),
                "a Test Lab device" to isAutomatedTestDevice("true", "qcom", arm, chromebook = false),
                "a phone" to isAutomatedTestDevice(null, "qcom", arm, chromebook = false),
                "an Intel Chromebook" to isAutomatedTestDevice(null, "bertha", x86, chromebook = true),
            )

        assertEquals(
            mapOf(
                "Play's OnePlus8Pro" to true,
                "Play's Pixel emulator" to true,
                "a Test Lab device" to true,
                "a phone" to false,
                "an Intel Chromebook" to false,
            ),
            devices,
        )
    }
}
