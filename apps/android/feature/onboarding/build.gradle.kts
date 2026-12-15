import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.onboarding"
}

dependencies {
    implementation(project(":feature:account"))
    implementation(project(":feature:plan"))

    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.core)
    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":feature:plan")))
}

val goalNextFixtures =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/goal-next.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
}
