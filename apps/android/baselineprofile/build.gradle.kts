plugins {
    id("zoonk.android.test")
    alias(libs.plugins.androidx.baselineprofile)
}

android {
    namespace = "com.zoonk.android.baselineprofile"
    targetProjectPath = ":app"
}

// Generated on one connected emulator or phone (API 33+, or rooted); see setup.md, Startup profiles.
baselineProfile {
    useConnectedDevices = true
}

dependencies {
    implementation(libs.androidx.benchmark.macro.junit4)
    implementation(libs.androidx.test.ext.junit)
    implementation(libs.androidx.test.uiautomator)
}
