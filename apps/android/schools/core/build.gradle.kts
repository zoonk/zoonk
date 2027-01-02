plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.core"
    testFixtures.enable = true
}

dependencies {
    api(project(":schools:api"))
    // What reads a picture is given it by [PhoneCamera].
    api(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.compose)
    implementation(libs.androidx.camera.lifecycle)
    implementation(project(":schools:paper"))
    implementation(project(":schools:resources"))
    implementation(libs.androidx.core)
    implementation(libs.androidx.lifecycle.process)
    implementation(libs.coil.compose)

    testFixturesImplementation(platform(libs.androidx.compose.bom))
    testFixturesImplementation(libs.androidx.compose.runtime)
    testFixturesImplementation(project(":core:runtime"))
    testFixturesImplementation(project(":schools:api"))
    testFixturesImplementation(libs.kotlinx.coroutines.test)
}
