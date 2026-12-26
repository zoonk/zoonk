package com.zoonk.android.data

import okhttp3.Response
import java.io.IOException

/** Why an event stream failed: the API's refusal, or the connection. */
fun streamFailure(
    t: Throwable?,
    response: Response?,
): ApiException =
    when {
        response != null && !response.isSuccessful -> apiRefusal(response.code) { response.body.string() }
        t is IOException -> ApiException(ApiError.Network)
        else -> ApiException(ApiError.Unavailable)
    }
