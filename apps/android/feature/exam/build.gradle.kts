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
}

val writingLineCases =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/src/exams/essays/_test-utils/writing-lines.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.writingLines", writingLineCases)
}
