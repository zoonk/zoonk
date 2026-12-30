pluginManagement {
    includeBuild("build-logic")
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ZoonkAndroid"

include(":app", ":api", ":baselineprofile", ":lint-checks")
include(":core:data", ":core:designsystem", ":core:lesson", ":core:navigation", ":core:resources", ":core:tutor", ":core:ui")
include(
    ":feature:account",
    ":feature:brands",
    ":feature:catalog",
    ":feature:conversation",
    ":feature:exam",
    ":feature:onboarding",
    ":feature:people",
    ":feature:stages",
    ":feature:practice",
    ":feature:player",
    ":feature:home",
)
