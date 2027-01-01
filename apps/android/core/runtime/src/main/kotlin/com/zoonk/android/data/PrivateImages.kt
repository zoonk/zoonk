package com.zoonk.android.data

import android.content.Context
import coil3.ImageLoader
import coil3.annotation.ExperimentalCoilApi
import coil3.memory.MemoryCache
import coil3.network.CacheStrategy
import coil3.network.DeDupeConcurrentRequestStrategy
import coil3.network.NetworkHeaders
import coil3.network.NetworkRequest
import coil3.network.NetworkResponse
import coil3.network.httpHeaders
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.Options
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import java.net.HttpURLConnection.HTTP_BAD_REQUEST

/**
 * Build each request from the session the screen shows, so a session change changes the request
 * and Coil cancels the old one. Private files are kept in memory per session, never on disk.
 */
class PrivateImages(
    apiBaseUrl: HttpUrl,
    val loader: ImageLoader,
    /** Paths under the API whose files are somebody's own, which only their session opens. */
    privateFolders: List<String> = listOf("files"),
) {
    private val files =
        apiBaseUrl
            .newBuilder()
            .addPathSegment("files")
            .addPathSegment("")
            .build()

    fun fileUrl(path: String) =
        files
            .newBuilder()
            .addPathSegments(path)
            .build()
            .toString()

    private val privatePaths = privateFolders.map { "${apiBaseUrl.encodedPath}$it/" }

    fun isPrivate(url: HttpUrl): Boolean =
        url.scheme == files.scheme && url.host == files.host && url.port == files.port && privatePaths.any(url.encodedPath::startsWith)

    fun headers(
        url: String,
        session: AuthenticatedSession?,
    ): Map<String, String> = if (session != null && url.toHttpUrlOrNull()?.let(::isPrivate) == true) mapOf(session.header) else emptyMap()

    fun request(
        context: Context,
        url: String,
        session: AuthenticatedSession?,
        thumbnailUrl: String? = null,
    ): ImageRequest {
        val parsed = url.toHttpUrlOrNull()
        val builder = ImageRequest.Builder(context)
        if (thumbnailUrl != null) {
            val privateThumbnail = thumbnailUrl.toHttpUrlOrNull()?.let(::isPrivate) == true
            val key =
                if (privateThumbnail) {
                    session?.let { MemoryCache.Key(thumbnailUrl, mapOf(SESSION_KEY to it.localId)) }
                } else {
                    MemoryCache.Key(thumbnailUrl)
                }
            builder.placeholderMemoryCacheKey(key)
        }
        if (parsed == null || !isPrivate(parsed)) return builder.data(url).build()
        session ?: return builder.data(null).build()
        return builder
            .data(url)
            .httpHeaders(session.header.let { (name, value) -> NetworkHeaders.Builder().set(name, value).build() })
            .memoryCacheKeyExtra(SESSION_KEY, session.localId)
            .diskCachePolicy(CachePolicy.DISABLED)
            .build()
    }

    fun forget(session: AuthenticatedSession) {
        val cache = loader.memoryCache ?: return
        cache.keys.filter { it.extras[SESSION_KEY] in setOf(null, session.localId) }.forEach(cache::remove)
    }

    /** What someone hides on their own page has a public address, so it's kept as any public picture until their session ends. */
    suspend fun clearSaved() = withContext(Dispatchers.IO) { loader.diskCache?.clear() }

    private companion object {
        const val SESSION_KEY = "session"
    }
}

@OptIn(ExperimentalCoilApi::class)
fun imageLoader(
    context: Context,
    http: OkHttpClient,
): ImageLoader =
    ImageLoader
        .Builder(context)
        .components {
            add(
                OkHttpNetworkFetcherFactory(
                    callFactory = { http.newBuilder().build() },
                    cacheStrategy = { KeepPicturesOnly },
                    concurrentRequestStrategy = { DeDupeConcurrentRequestStrategy() },
                ),
            )
        }.build()

/** Coil also keeps a 404 on disk for good, so a picture missing once would never be asked for again on that phone. */
@OptIn(ExperimentalCoilApi::class)
private object KeepPicturesOnly : CacheStrategy by CacheStrategy.DEFAULT {
    override suspend fun write(
        cacheResponse: NetworkResponse?,
        networkRequest: NetworkRequest,
        networkResponse: NetworkResponse,
        options: Options,
    ) = if (networkResponse.code >= HTTP_BAD_REQUEST) {
        CacheStrategy.WriteResult.DISABLED
    } else {
        CacheStrategy.DEFAULT.write(cacheResponse, networkRequest, networkResponse, options)
    }
}
