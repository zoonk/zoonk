package com.zoonk.android.data

import androidx.core.os.LocaleListCompat
import com.zoonk.api.ApiServices
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

/** [baseUrl] is the API's versioned root, ending in `/v1/`. */
class ApiClients(
    val baseUrl: HttpUrl,
    val http: OkHttpClient,
) {
    val streamingHttp: OkHttpClient = http.newBuilder().readTimeout(120, TimeUnit.SECONDS).build()

    private val regular = Memo(http)
    private val streaming = Memo(streamingHttp)

    fun clients(session: AuthenticatedSession?): ApiServices = regular[session]

    /** For writes the server answers slowly, such as grading an essay with a model. */
    fun streamingClients(session: AuthenticatedSession?): ApiServices = streaming[session]

    /** For a token that isn't a session yet. */
    fun bearer(token: String): ApiServices = ApiServices(baseUrl, http.withBearer(token))

    private inner class Memo(
        private val client: OkHttpClient,
    ) {
        private val anonymous by lazy { ApiServices(baseUrl, client) }
        private var latest: Pair<AuthenticatedSession, ApiServices>? = null

        @Synchronized
        operator fun get(session: AuthenticatedSession?): ApiServices {
            session ?: return anonymous
            latest?.takeIf { it.first == session }?.let { return it.second }
            return ApiServices(baseUrl, client.withBearer(session.bearerToken)).also { latest = session to it }
        }
    }
}

fun OkHttpClient.withBearer(token: String): OkHttpClient =
    newBuilder()
        .addInterceptor { chain ->
            chain.proceed(
                chain
                    .request()
                    .newBuilder()
                    .header("Authorization", "Bearer $token")
                    .build(),
            )
        }.build()

/** [automatedTest]: the device is a pre-launch robot ([isAutomatedTestDevice]). */
fun apiHttpClient(
    automatedTest: Boolean = false,
    configure: OkHttpClient.Builder.() -> Unit = {},
): OkHttpClient =
    OkHttpClient
        .Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .addInterceptor(ClientHeaders)
        .apply { if (automatedTest) addInterceptor(AutomatedTestHeader) }
        .apply(configure)
        .build()

private val AutomatedTestHeader =
    Interceptor { chain ->
        chain.proceed(
            chain
                .request()
                .newBuilder()
                .header(AUTOMATED_TEST_HEADER, AUTOMATED_TEST_HEADER_VALUE)
                .build(),
        )
    }

/**
 * The locale the app shows, so the API answers in its language rather than one related to a device language
 * Zoonk lacks. Where a request has no IP country (local runs), the API reads the country from its region.
 */
private val ClientHeaders =
    Interceptor { chain ->
        val locales = LocaleListCompat.getDefault()
        val shown = shownLocale(List(locales.size()) { locales[it]!! })
        chain.proceed(
            chain
                .request()
                .newBuilder()
                .header("Zoonk-Client-Features", "map-review")
                .header("Accept-Language", listOf(shown.language, shown.country).filter(String::isNotEmpty).joinToString("-"))
                .build(),
        )
    }
