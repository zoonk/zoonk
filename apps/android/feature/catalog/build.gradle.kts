plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.catalog"
}

dependencies {
    implementation(project(":feature:account"))
    implementation(project(":feature:onboarding"))
    implementation(project(":feature:today"))

    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.layout)
    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":feature:plan")))
}

val goalNextFixtures = rootProject.file("../../packages/core/fixtures/goal-next.json")
val todayFixtures = rootProject.file("../../packages/core/fixtures/today.json")

tasks.withType<Test>().configureEach {
    inputs.files(goalNextFixtures, todayFixtures)
    systemProperty("zoonk.goalNextFixtures", goalNextFixtures.absolutePath)
    systemProperty("zoonk.todayFixtures", todayFixtures.absolutePath)
}
