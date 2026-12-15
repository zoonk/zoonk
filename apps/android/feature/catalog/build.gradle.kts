import com.zoonk.buildlogic.fixturePath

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

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val todayFixtures = rootDir.file("../../packages/core/fixtures/today.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.todayFixtures", todayFixtures)
}
