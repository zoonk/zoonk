package com.zoonk.android.data

import org.junit.Assert.assertEquals
import org.junit.Test

class LocalApiBaseUrlTest {
    @Test
    fun `debug builds read apiBaseUrl from the packaged local resource`() {
        val url =
            resolveApiBaseUrl(
                defaultUrl = "http://localhost:4000",
                isDebug = true,
                openLocalProperties = { "apiBaseUrl=http://branch.api.zoonk.localhost:1355\n".byteInputStream() },
            )
        assertEquals("http://branch.api.zoonk.localhost:1355", url)
    }

    @Test
    fun `debug builds fall back to default url when resource is missing or blank`() {
        assertEquals(
            "http://localhost:4000",
            resolveApiBaseUrl(defaultUrl = "http://localhost:4000", isDebug = true, openLocalProperties = { null }),
        )
        assertEquals(
            "http://localhost:4000",
            resolveApiBaseUrl(
                defaultUrl = "http://localhost:4000",
                isDebug = true,
                openLocalProperties = { "apiBaseUrl=   \n".byteInputStream() },
            ),
        )
    }

    @Test
    fun `release builds ignore any local resource and keep the production url`() {
        val url =
            resolveApiBaseUrl(
                defaultUrl = "https://api.zoonk.com",
                isDebug = false,
                openLocalProperties = { "apiBaseUrl=http://branch.api.zoonk.localhost:1355\n".byteInputStream() },
            )
        assertEquals("https://api.zoonk.com", url)
    }
}
