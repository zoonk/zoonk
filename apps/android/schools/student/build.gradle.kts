import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.student"
}

dependencies {
    implementation(project(":core:lesson"))
    implementation(project(":schools:core"))
    implementation(project(":schools:resources"))
    implementation(libs.androidx.print)
    implementation(libs.androidx.webkit)
    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":core:lesson")))
    testImplementation(testFixtures(project(":core:runtime")))
    testImplementation(testFixtures(project(":schools:core")))
}

// The page the web keeps a country's sign language translator in, which this app's own has to match.
val translatorPage =
    isolated.rootProject.projectDirectory
        .file("../../apps/schools/src/components/signing/translator-page.ts")
        .asFile

tasks.withType<Test>().configureEach { fixturePath("zoonk.translatorPage", translatorPage) }
