import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.onboarding"
}

val goalNextFixtures =
    isolated.rootProject.projectDirectory
        .file("../../packages/core/fixtures/goal-next.json")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
}
