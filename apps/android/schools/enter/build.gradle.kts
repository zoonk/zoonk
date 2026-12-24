plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.enter"
}

dependencies {
    implementation(project(":schools:core"))
    implementation(project(":schools:resources"))

    // The square on a student's card, read on the device.
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.compose)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.zxing.core)

    testImplementation(testFixtures(project(":schools:core")))
}
