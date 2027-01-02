plugins {
    id("zoonk.jvm.library")
}

dependencies {
    testImplementation(libs.junit)
}

// The web reader's own pictures, so both are tested on the same ones.
tasks.withType<Test>().configureEach {
    val pictures = isolated.rootProject.projectDirectory.dir("../../packages/paper-scan/test/pictures")
    inputs.dir(pictures).withPathSensitivity(PathSensitivity.RELATIVE)
    systemProperty("pictures", pictures.asFile.path)
}
