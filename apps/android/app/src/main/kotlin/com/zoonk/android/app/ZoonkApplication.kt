package com.zoonk.android.app

import android.app.Application
import android.content.ComponentCallbacks2
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import kotlinx.coroutines.cancel
import java.io.InputStream
import java.util.Properties

class ZoonkApplication :
    Application(),
    SingletonImageLoader.Factory,
    ContainerApplication {
    override lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        startErrorReporting(this)
        container = AppContainer(this, resolveApiBaseUrl(), productAnalytics(this))
        container.scope.reportAccount(container.sessions.state)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader = container.images.loader

    // Robolectric calls this at each test's teardown and devices never do, so a test JVM doesn't keep every test's container:
    // https://github.com/robolectric/robolectric/blob/robolectric-4.17/robolectric/src/main/java/org/robolectric/android/internal/AndroidTestEnvironment.java#L551
    override fun onTerminate() {
        container.scope.cancel()
        super.onTerminate()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) container.cache.releaseInactive()
    }
}

private const val LOCAL_API_PROPERTIES = "zoonk-local-api.properties"

internal fun resolveApiBaseUrl(
    defaultUrl: String = BuildConfig.API_BASE_URL,
    isDebug: Boolean = BuildConfig.DEBUG,
    openLocalProperties: () -> InputStream? = {
        ZoonkApplication::class.java.classLoader?.getResourceAsStream(LOCAL_API_PROPERTIES)
    },
): String {
    if (!isDebug) return defaultUrl
    return openLocalProperties()?.use { stream ->
        Properties()
            .apply { load(stream.reader()) }
            .getProperty("apiBaseUrl")
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
    } ?: defaultUrl
}
