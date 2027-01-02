import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.library")
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.zoonk.android.designsystem"
    testFixtures.enable = true
    // LayoutParts.kt reads DEBUG, so a release build keeps none of the render tests' part markers.
    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation(project(":core:resources"))
    implementation(project(":core:navigation"))
    implementation(project(":core:data"))

    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.annotation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.layout)
    implementation(libs.androidx.compose.material3.adaptive.navigation)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.core)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.window)
    implementation(libs.coil.compose)
    implementation(libs.commonmark)
    implementation(libs.commonmark.ext.gfm.strikethrough)
    implementation(libs.commonmark.ext.gfm.tables)
    implementation(libs.kotlinx.coroutines.android)

    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)

    testFixturesApi(libs.androidx.window.testing)
    testFixturesImplementation(project(":core:resources"))
    testFixturesImplementation(composeBom)
    testFixturesImplementation(libs.androidx.compose.ui.test.junit4)
    testFixturesImplementation(libs.androidx.test.ext.junit)
    testFixturesCompileOnly(libs.robolectric)

    testImplementation(testFixtures(project(":core:data")))
    testImplementation(composeBom)
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
}

val rootDir = isolated.rootProject.projectDirectory
val mathRendering = rootDir.file("../../packages/learn/src/rich-text/native-math-fixtures.json").asFile
val nativeMathFixtures = rootDir.file("../../packages/utils/src/math-spans-native-fixtures.json").asFile
val rightToLeftFixtures = rootDir.file("../../packages/utils/src/right-to-left-native-fixtures.json").asFile
val nativeTutorMathFixtures = rootDir.file("../../packages/player/src/questions/tutor-math-native-fixtures.json").asFile
val syntaxGolden = rootDir.file("../../packages/learn/src/code/fixtures/syntax-golden.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.mathRendering", mathRendering)
    fixturePath("zoonk.mathFixtures", nativeMathFixtures)
    fixturePath("zoonk.rightToLeftFixtures", rightToLeftFixtures)
    fixturePath("zoonk.tutorMathFixtures", nativeTutorMathFixtures)
    fixturePath("zoonk.syntaxGolden", syntaxGolden)
}
