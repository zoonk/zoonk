import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.android.core.ui"
}

dependencies {
    implementation(project(":core:navigation"))
    implementation(project(":core:data"))

    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.core)
    implementation(libs.androidx.print)
    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":core:data")))
}

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val completionStories = rootDir.file("../../packages/core/fixtures/completion-stories.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.completionStories", completionStories)
}
