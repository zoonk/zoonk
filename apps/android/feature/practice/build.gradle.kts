plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.practice"
}

dependencies {
    implementation(project(":core:lesson"))
    implementation(project(":core:tutor"))

    testImplementation(testFixtures(project(":core:lesson")))
}
