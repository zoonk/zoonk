plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.core"
    testFixtures.enable = true
}

dependencies {
    api(project(":schools:api"))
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
