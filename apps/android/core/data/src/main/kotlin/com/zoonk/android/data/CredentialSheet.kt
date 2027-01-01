package com.zoonk.android.data

import android.content.Context
import android.content.MutableContextWrapper
import android.os.CancellationSignal
import androidx.credentials.CredentialManagerCallback
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * Asks Credential Manager something on a sheet over [activity]. Android's credential service holds all it's given long
 * after it answers, so what it gets lets go of the activity and of whoever waits
 * (https://developer.android.com/identity/passkeys/sign-in-with-passkeys).
 */
suspend fun <T, E : Exception> askOnSheet(
    activity: Context,
    ask: (Context, CancellationSignal, Executor, CredentialManagerCallback<T, E>) -> Unit,
): T =
    suspendCancellableCoroutine { waiting ->
        val answer = SheetAnswer<T, E>(waiting, SheetContext(activity))
        val cancellation = CancellationSignal()
        waiting.invokeOnCancellation {
            answer.letGo()
            cancellation.cancel()
        }
        ask(answer.context, cancellation, Runnable::run, answer)
    }

private class SheetAnswer<T, E : Exception>(
    waiting: CancellableContinuation<T>,
    val context: SheetContext,
) : CredentialManagerCallback<T, E> {
    private val waiting = AtomicReference<CancellableContinuation<T>?>(waiting)

    override fun onResult(result: T) {
        letGo()?.resume(result)
    }

    override fun onError(e: E) {
        letGo()?.resumeWithException(e)
    }

    fun letGo(): CancellableContinuation<T>? {
        context.letGo()
        return waiting.getAndSet(null)
    }
}

private class SheetContext(
    activity: Context,
) : MutableContextWrapper(activity) {
    private val application = activity.applicationContext

    fun letGo() {
        baseContext = application
    }

    /** The service also keeps the context it was made from. */
    override fun getSystemService(name: String): Any? =
        if (name == CREDENTIAL_SERVICE) application.getSystemService(name) else super.getSystemService(name)
}
