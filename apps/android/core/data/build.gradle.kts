import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.library")
    alias(libs.plugins.kotlin.serialization)
}

fun environment(name: String) = "\"${providers.environmentVariable(name).getOrElse("")}\""

fun property(name: String) = "\"${providers.gradleProperty(name).get()}\""

android {
    namespace = "com.zoonk.android.data"

    buildTypes {
        debug {
            buildConfigField("String", "GOOGLE_SERVER_CLIENT_ID", environment("GOOGLE_SERVER_CLIENT_ID"))
            buildConfigField("String", "APPLE_CLIENT_ID", environment("APPLE_CLIENT_ID"))
            // The API refuses tokens for `com.zoonk.debug`, so a debug build sends none rather than spend Google decodes.
            buildConfigField("String", "PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER", "\"\"")
            buildConfigField("String", "VERSION_NAME", "\"${providers.gradleProperty("zoonk.versionName").get()}-debug\"")
            // A debug build doesn't say what it is, so the API never counts it as an old one.
            buildConfigField("String", "API_CLIENT", "\"\"")
        }

        release {
            buildConfigField("String", "GOOGLE_SERVER_CLIENT_ID", property("googleServerClientId"))
            buildConfigField("String", "APPLE_CLIENT_ID", property("appleClientId"))
            buildConfigField("String", "PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER", property("playIntegrityCloudProjectNumber"))
            buildConfigField("String", "VERSION_NAME", "\"${providers.gradleProperty("zoonk.versionName").get()}\"")
            buildConfigField("String", "API_CLIENT", "\"android/${providers.gradleProperty("zoonk.versionName").get()}\"")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    testFixtures.enable = true
}

dependencies {
    implementation(project(":core:resources"))
    api(project(":core:navigation"))
    api(project(":api"))

    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.annotation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.core)
    implementation(libs.androidx.exifinterface)
    implementation(libs.androidx.lifecycle.process)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)

    // API runtime, session and private pictures.
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.datastore)
    implementation(libs.androidx.datastore.tink)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.okhttp.sse)
    implementation(libs.tink.android)
    releaseImplementation(libs.sentry.okhttp)

    // Account and Plus.
    implementation(libs.billing.ktx)
    implementation(libs.play.integrity)

    // Whether Play has a newer build for this device.
    implementation(libs.play.app.update)

    // Speech clips and recorded answers.
    implementation(libs.androidx.media3.exoplayer)

    // Live calls.
    implementation(libs.webrtc)

    // Code sandbox.
    implementation(libs.androidx.webkit)

    // Study reminder pushes.
    implementation(libs.firebase.messaging)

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
val nativeProfileFixtures = rootDir.file("../../packages/core/src/profile/questions/profile-native-fixtures.json").asFile
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val todayFixtures = rootDir.file("../../packages/core/fixtures/today.json").asFile
val playSets = rootDir.file("../../packages/core/fixtures/play-sets.json").asFile
val drawnLessons = rootDir.file("../../packages/core/fixtures/drawn-lessons").asFile
val codeRunEvents = rootDir.file("../../packages/core/src/library/activities/programs/code-run-events.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.profileFixtures", nativeProfileFixtures)
    fixturePath("zoonk.codeRunEvents", codeRunEvents)
    fixturePath("zoonk.drawnLessons", drawnLessons)
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.todayFixtures", todayFixtures)
    fixturePath("zoonk.playSets", playSets)
}
