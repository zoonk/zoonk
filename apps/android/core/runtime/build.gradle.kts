import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.library")
    id("zoonk.android.compose")
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.zoonk.android.runtime"
    testFixtures.enable = true
    // TestLab.kt reads DEBUG: a debug build is never a store's robot.
    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    api(project(":api"))

    implementation(libs.androidx.browser)
    implementation(libs.androidx.core)
    implementation(libs.androidx.exifinterface)
    implementation(libs.kotlinx.coroutines.play.services)

    // API runtime, sealed files and private pictures.
    implementation(libs.androidx.datastore)
    implementation(libs.androidx.datastore.tink)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.okhttp.sse)
    implementation(libs.tink.android)

    // The shells' back stacks.
    implementation(libs.androidx.lifecycle.viewmodel.navigation3)
    implementation(libs.androidx.navigation3.runtime)

    // Whether Play has a newer build for this device.
    implementation(libs.play.app.update)

    // Speech clips and recorded answers.
    implementation(libs.androidx.media3.exoplayer)

    // Code sandbox.
    implementation(libs.androidx.webkit)

    testFixturesApi(platform(libs.androidx.compose.bom))
    testFixturesApi(libs.androidx.compose.runtime)
    testFixturesApi(libs.androidx.compose.ui.test.junit4)
    testFixturesApi(libs.kotlinx.coroutines.test)
    testFixturesApi(libs.okhttp.mockwebserver3)
}

val rootDir = isolated.rootProject.projectDirectory
val playSets = rootDir.file("../../packages/core/fixtures/play-sets.json").asFile
val drawnLessons = rootDir.file("../../packages/core/fixtures/drawn-lessons").asFile
val codeRunEvents = rootDir.file("../../packages/core/src/library/activities/programs/code-run-events.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.codeRunEvents", codeRunEvents)
    fixturePath("zoonk.drawnLessons", drawnLessons)
    fixturePath("zoonk.playSets", playSets)
}
