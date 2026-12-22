import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.plan"
}

dependencies {
    implementation(project(":core:tutor"))

    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.compose.material3.adaptive.navigation3)
    implementation(libs.coil.compose)
}

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val todayFixtures = rootDir.file("../../packages/core/fixtures/today.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.todayFixtures", todayFixtures)
}
