import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.practice"
}

dependencies {
    implementation(project(":core:lesson"))
    implementation(project(":core:tutor"))

    testImplementation(testFixtures(project(":core:lesson")))
}

// A practice of every tool, turn by turn, as the API sends them.
val practiceGuides =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/practice-guides.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.practiceGuides", practiceGuides)
}
