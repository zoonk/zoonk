package com.zoonk.android.data

import java.io.InputStream
import java.util.Properties

private const val LOCAL_API_PROPERTIES = "zoonk-local-api.properties"

/** Where the app's API is: [defaultUrl], or in a debug build the local one its APK names (`packageLocalApi`). */
fun resolveApiBaseUrl(
    defaultUrl: String,
    isDebug: Boolean,
    openLocalProperties: () -> InputStream? = {
        ApiClients::class.java.classLoader?.getResourceAsStream(LOCAL_API_PROPERTIES)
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
