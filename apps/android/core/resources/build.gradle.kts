import com.zoonk.buildlogic.translateResources

plugins {
    id("zoonk.android.library")
}

android {
    // The app's original namespace, so every `com.zoonk.android.R` reference reads these resources.
    namespace = "com.zoonk.android"
}

translateResources(
    app = "learners",
    webCatalogs = listOf("apps/main", "apps/api", "packages/learn", "packages/player", "packages/i18n"),
    strict = { it != "debug" },
)
