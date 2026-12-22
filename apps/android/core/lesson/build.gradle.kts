import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.zoonk.android.core.lesson"
    testFixtures.enable = true
}

dependencies {
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.core)
    implementation(libs.coil.compose)

    testFixturesImplementation(project(":core:data"))
}

// Main's stuck-learner thresholds, which the hint offer's test holds the app to.
val runProgress =
    isolated.rootProject.projectDirectory
        .file("../../packages/player/src/activities/_utils/run-progress.ts")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.runProgress", runProgress)
}
