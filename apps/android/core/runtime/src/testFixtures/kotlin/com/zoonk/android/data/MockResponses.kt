package com.zoonk.android.data

import mockwebserver3.MockResponse
import mockwebserver3.SocketEffect

fun jsonResponse(
    body: String,
    code: Int = 200,
): MockResponse =
    MockResponse
        .Builder()
        .code(code)
        .addHeader("Content-Type", "application/json")
        .body(body)
        .build()

fun errorResponse(
    code: Int,
    errorCode: String,
) = jsonResponse("""{"error":{"code":"$errorCode","message":"No"}}""", code)

/** An event stream; a dropped one ends before the length it announced, as a lost connection does. */
fun eventStream(
    vararg events: String,
    drop: Boolean = false,
    date: String? = null,
): MockResponse {
    val body = events.joinToString("")
    val builder =
        MockResponse
            .Builder()
            .addHeader("Content-Type", "text/event-stream")
            .body(body)
    date?.let { builder.setHeader("Date", it) }
    if (drop) builder.setHeader("Content-Length", body.length + 100).onResponseEnd(SocketEffect.CloseSocket())
    return builder.build()
}
