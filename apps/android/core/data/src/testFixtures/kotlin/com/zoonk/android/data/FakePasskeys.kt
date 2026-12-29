package com.zoonk.android.data

import android.app.Activity
import com.zoonk.api.models.DeletedPasskey
import kotlinx.coroutines.CompletableDeferred
import kotlin.coroutines.cancellation.CancellationException

/** A device whose prompts answer what a test says, or wait for [answer]. */
class FakePasskeys(
    override val isSupported: Boolean = true,
    override var canCreate: Boolean = true,
) : Passkeys {
    val signed = mutableListOf<String>()
    val created = mutableListOf<String>()
    val hosts = mutableListOf<Activity>()
    val forgotten = mutableListOf<DeletedPasskey>()
    var closed = 0

    /** Off where a test has no window, which a real prompt needs. */
    var asksForWindow = false
    var signAnswer = CompletableDeferred<PasskeyAnswer>()
    var createAnswer = CompletableDeferred<PasskeyAnswer>()

    override suspend fun sign(
        host: suspend () -> Activity,
        requestJson: String,
        onlyHere: Boolean,
    ) = prompt(host, signed, requestJson, signAnswer)

    override suspend fun create(
        host: suspend () -> Activity,
        requestJson: String,
    ) = prompt(host, created, requestJson, createAnswer)

    override suspend fun forget(passkey: DeletedPasskey) {
        forgotten += passkey
    }

    private suspend fun prompt(
        host: suspend () -> Activity,
        shown: MutableList<String>,
        requestJson: String,
        answer: CompletableDeferred<PasskeyAnswer>,
    ): PasskeyAnswer {
        if (asksForWindow) hosts += host()
        shown += requestJson
        return try {
            answer.await()
        } catch (e: CancellationException) {
            closed++
            throw e
        }
    }
}
