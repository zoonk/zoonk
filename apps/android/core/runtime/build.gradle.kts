import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.library")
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
    implementation(project(":core:resources"))
    api(project(":api"))

    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.annotation)
    implementation(libs.androidx.browser)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.core)
    implementation(libs.androidx.exifinterface)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)

    // API runtime, sealed files and private pictures.
    implementation(libs.androidx.datastore)
    implementation(libs.androidx.datastore.tink)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.okhttp.sse)
    implementation(libs.tink.android)

    // Whether Play has a newer build for this device.
    implementation(libs.play.app.update)

    // Speech clips and recorded answers.
    implementation(libs.androidx.media3.exoplayer)

    // Code sandbox.
    implementation(libs.androidx.webkit)

    testFixturesImplementation(composeBom)
    testFixturesImplementation(libs.androidx.compose.runtime)
    testFixturesImplementation(libs.androidx.compose.ui.test.junit4)
    testFixturesImplementation(libs.kotlinx.coroutines.test)
    testFixturesImplementation(libs.okhttp.mockwebserver3)

    testImplementation(composeBom)
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver3)
}

val rootDir = isolated.rootProject.projectDirectory
val playSets = rootDir.file("../../packages/core/fixtures/play-sets.json").asFile
val codeRunEvents = rootDir.file("../../packages/core/src/library/activities/programs/code-run-events.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.codeRunEvents", codeRunEvents)
    fixturePath("zoonk.playSets", playSets)
}
