package com.zoonk.android.data

import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.Response

/**
 * Tells the API which build asks ([client], such as `android/2.14.0`, or null in a debug build, which says nothing), and
 * reads from each of its answers, before anything decodes it, whether that build is too old ([onAnswer]).
 *
 * A network interceptor, so it sees each hop: a file the API redirects to storage gives storage no version and takes no
 * answer from it.
 */
internal class ClientVersion(
    private val api: HttpUrl,
    private val client: String?,
    private val onAnswer: (isTooOld: Boolean) -> Unit,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (!request.url.isIn(api)) return chain.proceed(request)
        val named = if (client == null) request else request.newBuilder().header("Zoonk-Client", client).build()
        return chain.proceed(named).also { onAnswer(it.header("Zoonk-Update") == "required") }
    }
}

private fun HttpUrl.isIn(root: HttpUrl) =
    scheme == root.scheme && host == root.host && port == root.port && encodedPath.startsWith(root.encodedPath)
