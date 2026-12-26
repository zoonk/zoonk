import com.zoonk.buildlogic.translateResources

plugins {
    id("zoonk.android.library")
}

android {
    namespace = "com.zoonk.schools"
}

translateResources(
    app = "schools",
    webCatalogs = listOf("apps/schools", "apps/main", "apps/api", "packages/learn", "packages/player", "packages/i18n"),
    // No build of this app is in a store yet. One that goes there says a missing translation, as Zoonk's own does.
    strict = { false },
)
