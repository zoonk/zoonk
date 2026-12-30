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
    implementation(libs.androidx.media3.exoplayer)
    implementation(libs.coil.compose)

    testFixturesImplementation(project(":core:data"))
}

// Main's stuck-learner thresholds, which the hint offer's test holds the app to.
val runProgress =
    isolated.rootProject.projectDirectory
        .file("../../packages/player/src/activities/_utils/run-progress.ts")
        .asFile

// The web listener's sounds and the answers each must get.
val listeningFixtures =
    isolated.rootProject.projectDirectory
        .file("../../packages/player/src/listening/fixtures")
        .asFile

// Every kind of instrument's set, as the API sends it.
val playSets =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/play-sets.json")
        .asFile

// Sets left halfway, as every client keeps them in a lesson's draft.
val playWork =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/play-work.json")
        .asFile

// Two drawn lessons, as the API sends them.
val drawnLessons =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/drawn-lessons")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.drawnLessons", drawnLessons)
    fixturePath("zoonk.listeningFixtures", listeningFixtures)
    fixturePath("zoonk.playSets", playSets)
    fixturePath("zoonk.playWork", playWork)
    fixturePath("zoonk.runProgress", runProgress)
}
