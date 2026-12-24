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
    implementation(project(":core:lesson"))
    implementation(project(":core:tutor"))

    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":core:lesson")))
}
