package com.zoonk.android.data

import org.junit.Assert.assertEquals
import org.junit.Test

class LocalApiBaseUrlTest {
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
