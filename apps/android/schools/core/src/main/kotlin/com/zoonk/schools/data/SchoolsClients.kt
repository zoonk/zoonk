package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.performed
import com.zoonk.schools.api.SchoolsServices
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import java.io.IOException
import java.net.HttpURLConnection.HTTP_ACCEPTED
import kotlin.time.Duration.Companion.seconds
import retrofit2.Response as Answer

/**
 * The schools' operations, sent as whoever asks. A request always carries the token of the session that started it, and one that
 * needs its person to prove it's them asks for that by itself.
 */
class SchoolsClients(
    val baseUrl: HttpUrl,
    client: OkHttpClient,
    private val secondStep: SecondStep,
) {
    val http: OkHttpClient = client.newBuilder().addInterceptor(::refuseHeld).build()
    private val anonymous by lazy { SchoolsServices(baseUrl, http) }
    private var latest: Pair<AuthenticatedSession, SchoolsServices>? = null

    /** Throws [ApiException]. */
    suspend fun <T> ask(
        session: AuthenticatedSession?,
        operation: suspend SchoolsServices.() -> Answer<T>,
    ): T = ask({ clients(session) }, operation)

    /** For what a model may read before the school answers, such as a text in a student's own words. Throws [ApiException]. */
    suspend fun <T> askSlowly(
        session: AuthenticatedSession,
        operation: suspend SchoolsServices.() -> Answer<T>,
    ): T = ask({ SchoolsServices(baseUrl, http.signedBy(session).patient()) }, operation)

    private suspend fun <T> ask(
        services: () -> SchoolsServices,
        operation: suspend SchoolsServices.() -> Answer<T>,
    ): T =
        secondStep.around {
            performed {
                try {
                    services().operation()
                } catch (_: HeldForOffice) {
                    throw ApiException(ApiError.Unavailable, code = HELD)
                }
            }
        }

    @Synchronized
    private fun clients(session: AuthenticatedSession?): SchoolsServices {
        session ?: return anonymous
        latest?.takeIf { it.first == session }?.let { return it.second }
        return SchoolsServices(baseUrl, http.signedBy(session)).also { latest = session to it }
    }

    private fun OkHttpClient.patient() = newBuilder().readTimeout(SLOW).build()

    private fun OkHttpClient.signedBy(session: AuthenticatedSession) =
        newBuilder()
            .addInterceptor { chain ->
                val (name, value) = session.header
                chain.proceed(
                    chain
                        .request()
                        .newBuilder()
                        .header(name, value)
                        .build(),
                )
            }.build()
}

private const val HELD = "HELD"
private const val TOO_MANY_TRIES = "TOO_MANY_TRIES"
private val SLOW = 120.seconds

private class HeldForOffice : IOException()

/** `{"held": true}` isn't an operation's answer, so nothing could read it as one. */
private fun refuseHeld(chain: Interceptor.Chain): Response {
    val response = chain.proceed(chain.request())
    if (response.code != HTTP_ACCEPTED) return response
    response.close()
    throw HeldForOffice()
}

/** Its person left the school before it arrived, so it's with the office, who decides. */
val ApiException.isHeld: Boolean get() = code == HELD

/** What an operation that asks for nothing is sent. */
val NOTHING_SENT: JsonElement = JsonObject(emptyMap())

/** Why the school's side turned it down (`REFUSED`), in the contract's one word. */
val ApiException.reason: String?
    get() = ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull

/** Whose name a refusal is about, such as who is signed in here. */
val ApiException.nameInRefusal: String?
    get() = ((details as? JsonObject)?.get("name") as? JsonPrimitive)?.contentOrNull

/** The same word, of a change that failed. Too many tries has a code of its own. */
val MutationResult.Failed.refusal: String?
    get() = if (code == TOO_MANY_TRIES) "tooMany" else ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull

/** Too many wrong tries for one day. */
val ApiException.isTooManyTries: Boolean get() = code == TOO_MANY_TRIES

/** The person proves it's them first, and the same request goes again. */
val ApiException.needsSecondStep: Boolean get() = code == "SECOND_STEP_NEEDED"
