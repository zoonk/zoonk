import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.exam"
}

dependencies {
    implementation(project(":core:tutor"))

    implementation(libs.androidx.compose.material3.adaptive)

    testImplementation(libs.coil.compose)
}

val writingLineCases =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/src/exams/essays/_test-utils/writing-lines.json")
        .asFile

val writingGuides =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/writing-guides.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.writingGuides", writingGuides)
    fixturePath("zoonk.writingLines", writingLineCases)
}
