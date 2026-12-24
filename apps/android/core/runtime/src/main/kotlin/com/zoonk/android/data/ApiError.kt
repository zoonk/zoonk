package com.zoonk.android.data

import com.zoonk.api.ApiJson
import com.zoonk.api.UnreadableAnswer
import com.zoonk.api.models.Error
import com.zoonk.api.models.ErrorError
import com.zoonk.api.operation
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import retrofit2.Invocation
import retrofit2.Response
import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException

enum class ApiError {
    Network,
    NotFound,
    Unauthorized,
    Unavailable,

    /** The answer needs a value this build doesn't know. */
    UpdateNeeded,
}

/**
 * [code] is the API's error code (`RATE_LIMIT_EXCEEDED`) when it sent one, with its [details];
 * [status] is the HTTP status, for refusals the error alone doesn't tell apart (402, 403, 429).
 * [operation] names the request (`GET /v1/me/summary`), and [cause] is why an answer couldn't be read.
 */
class ApiException(
    val error: ApiError,
    val code: String? = null,
    val status: Int? = null,
    val details: JsonElement? = null,
    val operation: String? = null,
    cause: Throwable? = null,
) : Exception(code ?: error.name, cause)

/**
 * [perform] already told an answer that breaks the contract apart, so a value that doesn't read after it ([recode]) is one the
 * API added since this build.
 */
fun Throwable.toApiError(): ApiError =
    when (this) {
        is ApiException -> error
        is IOException -> ApiError.Network
        is SerializationException -> ApiError.UpdateNeeded
        else -> ApiError.Unavailable
    }

/**
 * Throws [ApiException]: no connection is [ApiError.Network], 401 [ApiError.Unauthorized], 404
 * [ApiError.NotFound], anything else or an unreadable body [ApiError.Unavailable]. Cancellation
 * propagates.
 */
suspend inline fun <reified T> perform(noinline call: suspend () -> Response<T>): T {
    val response = send(call)
    // Retrofit gives no body for a 204.
    @Suppress("UNCHECKED_CAST")
    return response.body()
        ?: if (T::class == Unit::class) Unit as T else throw ApiException(ApiError.Unavailable, operation = response.operation)
}

/** [perform] where the answer's type is known only to the caller; no answer at all is [Unit]. */
suspend fun <T> performed(call: suspend () -> Response<T>): T {
    val response = send(call)
    // Retrofit gives no body for a 204, whose operation answers Unit.
    @Suppress("UNCHECKED_CAST")
    return response.body() ?: Unit as T
}

/** Like [perform], for the operations that answer `null` when there's nothing yet (a conversation before its first question). */
suspend fun <T> performOrNull(call: suspend () -> Response<T>): T? = send(call).body()

@PublishedApi
internal suspend fun <T> send(call: suspend () -> Response<T>): Response<T> {
    val response =
        try {
            call()
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(ApiError.Network)
        } catch (e: UnreadableAnswer) {
            throw ApiException(ApiError.Unavailable, operation = e.operation, cause = e.cause)
        } catch (e: SerializationException) {
            throw ApiException(ApiError.Unavailable, cause = e)
        }
    if (response.isSuccessful) return response
    throw apiRefusal(response.code(), response.operation) { response.errorBody()?.string() }
}

@PublishedApi
internal val Response<*>.operation: String?
    get() =
        raw()
            .request
            .tag(Invocation::class.java)
            ?.method()
            ?.annotations
            ?.operation()

fun apiRefusal(
    status: Int,
    operation: String? = null,
    body: () -> String?,
): ApiException {
    val error =
        when (status) {
            401 -> ApiError.Unauthorized
            404 -> ApiError.NotFound
            else -> ApiError.Unavailable
        }
    val refusal = errorBody(body)
    return ApiException(error, refusal?.code, status, refusal?.details, operation)
}

private fun errorBody(body: () -> String?): ErrorError? =
    try {
        body()?.let { ApiJson.decodeFromString<Error>(it).error }
    } catch (e: SerializationException) {
        null
    } catch (e: IOException) {
        null
    }
