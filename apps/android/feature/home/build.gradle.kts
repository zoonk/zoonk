import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.home"
}

dependencies {
    implementation(project(":core:tutor"))

    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
}

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val learnFixtures = rootDir.file("../../packages/core/fixtures/learn.json").asFile
val completionStories = rootDir.file("../../packages/core/fixtures/completion-stories.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.learnFixtures", learnFixtures)
    fixturePath("zoonk.completionStories", completionStories)
}
