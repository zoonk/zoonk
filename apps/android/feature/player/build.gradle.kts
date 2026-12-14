plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.player"

    testOptions.unitTests.all { test ->
        // The player's Robolectric suite dominates its test shard when kept on a single JVM.
        test.maxParallelForks = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 2)
    }
}

dependencies {
    implementation(project(":feature:account"))
    implementation(project(":feature:activities"))
    implementation(project(":feature:onboarding"))
    implementation(project(":feature:plan"))

    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":feature:activities")))
    testImplementation(testFixtures(project(":feature:plan")))
}
