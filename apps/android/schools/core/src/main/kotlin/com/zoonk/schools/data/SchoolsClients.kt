package com.zoonk.schools.data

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
import okhttp3.OkHttpClient
import retrofit2.Response

/**
 * The schools' operations, sent as whoever asks. A request always carries the token of the session that started it, and one that
 * needs its person to prove it's them asks for that by itself.
 */
class SchoolsClients(
    val baseUrl: HttpUrl,
    val http: OkHttpClient,
    private val secondStep: SecondStep,
) {
    private val anonymous by lazy { SchoolsServices(baseUrl, http) }
    private var latest: Pair<AuthenticatedSession, SchoolsServices>? = null

    /** Throws [ApiException]. */
    suspend fun <T> ask(
        session: AuthenticatedSession?,
        operation: suspend SchoolsServices.() -> Response<T>,
    ): T = secondStep.around { performed { clients(session).operation() } }

    @Synchronized
    private fun clients(session: AuthenticatedSession?): SchoolsServices {
        session ?: return anonymous
        latest?.takeIf { it.first == session }?.let { return it.second }
        return SchoolsServices(baseUrl, http.signedBy(session)).also { latest = session to it }
    }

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

/** What an operation that asks for nothing is sent. */
val NOTHING_SENT: JsonElement = JsonObject(emptyMap())

/** Why the school's side turned it down (`REFUSED`), in the contract's one word. */
val ApiException.reason: String?
    get() = ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull

/** The same word, of a change that failed. */
val MutationResult.Failed.refusal: String?
    get() = ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull

/** Too many wrong tries for one day. */
val ApiException.isTooManyTries: Boolean get() = code == "TOO_MANY_TRIES"

/** The person proves it's them first, and the same request goes again. */
val ApiException.needsSecondStep: Boolean get() = code == "SECOND_STEP_NEEDED"
