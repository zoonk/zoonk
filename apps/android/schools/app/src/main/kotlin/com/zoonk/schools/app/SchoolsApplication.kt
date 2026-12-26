package com.zoonk.schools.app

import android.app.Application
import android.content.ComponentCallbacks2
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import com.zoonk.android.data.resolveApiBaseUrl

class SchoolsApplication :
    Application(),
    HoldsSchoolsContainer,
    SingletonImageLoader.Factory {
    override lateinit var container: SchoolsContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container =
            SchoolsContainer(
                this,
                resolveApiBaseUrl(BuildConfig.API_BASE_URL, BuildConfig.DEBUG),
                client = "android-school/${BuildConfig.VERSION_NAME}".takeUnless { BuildConfig.DEBUG },
            )
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader = container.images.loader

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) container.cache.releaseInactive()
    }
}
