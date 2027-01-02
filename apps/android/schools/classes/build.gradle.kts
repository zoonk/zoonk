plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.classes"
}

dependencies {
    implementation(project(":schools:core"))
    implementation(project(":schools:resources"))

    testImplementation(testFixtures(project(":schools:core")))
}
