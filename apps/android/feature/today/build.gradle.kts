plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.today"
}

dependencies {
    implementation(project(":feature:account"))
    implementation(project(":feature:conversation"))
    implementation(project(":feature:exam"))
    implementation(project(":feature:onboarding"))
    implementation(project(":feature:plan"))
    implementation(project(":feature:player"))

    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)

    testImplementation(testFixtures(project(":feature:plan")))
}

val goalNextFixtures = rootProject.file("../../packages/core/fixtures/goal-next.json")
val todayFixtures = rootProject.file("../../packages/core/fixtures/today.json")
val completionStories = rootProject.file("../../packages/core/fixtures/completion-stories.json")

tasks.withType<Test>().configureEach {
    inputs.files(goalNextFixtures, todayFixtures, completionStories)
    systemProperty("zoonk.goalNextFixtures", goalNextFixtures.absolutePath)
    systemProperty("zoonk.todayFixtures", todayFixtures.absolutePath)
    systemProperty("zoonk.completionStories", completionStories.absolutePath)
}
