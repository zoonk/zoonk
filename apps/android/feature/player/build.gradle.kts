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

// Every kind of instrument's set, as the API sends it.
val playSets =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/play-sets.json")
        .asFile

// A practice of every tool, turn by turn, as the API sends them.
val practiceGuides =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/practice-guides.json")
        .asFile

// The lessons the web's reducer tests play, which LessonScenarioTest replays.
val lessonScenarios =
    isolated.rootProject.projectDirectory
        .file("../../packages/player/src/lesson/lesson-scenarios-native-fixtures.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.lessonScenarios", lessonScenarios)
    fixturePath("zoonk.playSets", playSets)
    fixturePath("zoonk.practiceGuides", practiceGuides)
}
