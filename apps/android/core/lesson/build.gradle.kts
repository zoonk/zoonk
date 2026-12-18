import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.core.lesson"
    testFixtures.enable = true
}

dependencies {
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.core)
    implementation(libs.coil.compose)

    testFixturesImplementation(project(":core:data"))
}

val situations =
    isolated.rootProject.projectDirectory
        .dir("../../packages/core/src/library/simulations/golden")
        .asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.situations", situations)
}
