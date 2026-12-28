import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.player"

    testOptions.unitTests.all { test ->
        // The player's Robolectric suite dominates its test shard when kept on a single JVM.
        test.maxParallelForks = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 2)
    }
}

dependencies {
    implementation(project(":core:lesson"))
    implementation(project(":core:tutor"))

    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":core:lesson")))
}

// Every kind of instrument's set, as the API sends it, which the shared player's test fixtures read.
val playSets =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/play-sets.json")
        .asFile

// Two drawn lessons, as the API sends them.
val drawnLessons =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/drawn-lessons")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.drawnLessons", drawnLessons)
    fixturePath("zoonk.playSets", playSets)
}
