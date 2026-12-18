package com.zoonk.android.data

import kotlinx.serialization.SerializationException

/** What a learner was shown when something failed, in main's words where main shows the same (`reportShownFailure`). */
enum class ShownFailure(
    val kind: String,
) {
    ChangeNotSaved("a change that didn't save"),
    AnswersNotSent("answers that didn't go through"),
    ContentNotLoaded("content that didn't load"),
    PreparationFailed("something being prepared that failed"),
    PreparationNotStarted("something being prepared that never started"),
    SignInFailed("a sign-in that didn't go through"),
}

/**
 * One issue per [kind] and [screen], as main groups them; [status] and [code] are the API's answer, when there was one.
 * [operation] is the request that failed, and [cause] and [reason] say why when it wasn't the API's refusal, such as an
 * answer that doesn't match the contract.
 */
data class ShownFailureReport(
    val kind: String,
    val screen: String,
    val status: Int? = null,
    val code: String? = null,
    val operation: String? = null,
    val cause: String? = null,
    val reason: String? = null,
)

/**
 * Failures learners are shown, sent by [reporter], which the app sets where Sentry starts, in release builds only. The
 * API reports what it fails at, but not a refusal it meant (a request this app sent wrong, an answer it can't read), so
 * this is how those reach us. Each operation reports once, as it fails.
 */
object ShownFailures {
    @Volatile
    var reporter: ((ShownFailureReport) -> Unit)? = null

    /** Main's first path segment for the screen on top, which the app's frame keeps current. */
    @Volatile
    var screen: String = "today"

    /** For the API's answer, or no answer: only an unexpected one is sent ([isUnexpected]). */
    fun report(
        failure: ShownFailure,
        error: ApiError,
        status: Int? = null,
        code: String? = null,
    ) {
        if (isUnexpected(error, code)) send(ShownFailureReport(failure.kind, screen, status, code))
    }

    fun report(
        failure: ShownFailure,
        cause: Throwable,
    ) {
        val api = cause as? ApiException
        if (!isUnexpected(cause.toApiError(), api?.code)) return
        val unexpected = if (api == null) cause else api.cause
        send(
            ShownFailureReport(
                failure.kind,
                screen,
                api?.status,
                api?.code,
                api?.operation,
                unexpected?.javaClass?.simpleName,
                (unexpected as? SerializationException)?.reason(),
            ),
        )
    }

    /** For a failure that isn't a request's, such as a run that stopped. */
    fun report(failure: ShownFailure) = send(ShownFailureReport(failure.kind, screen))

    private fun send(report: ShownFailureReport) {
        reporter?.invoke(report)
    }
}

/**
 * The decoder names the field, the type and where in the answer, then quotes the answer itself, which can carry what a
 * learner wrote, so the quote is left out.
 */
private fun SerializationException.reason(): String? = message?.substringBefore("\nJSON input:")?.trim()

/**
 * Being offline, a session that ended and something that's gone are expected, and so are the API's admission refusals
 * (a limit, Plus, signing up), which every screen that can meet them explains.
 */
fun isUnexpected(
    error: ApiError,
    code: String?,
): Boolean = error == ApiError.Unavailable && code !in ADMISSION_REFUSALS

private val ADMISSION_REFUSALS = setOf("PLUS_REQUIRED", "SIGN_UP_REQUIRED", "SLOW_DOWN", "USAGE_LIMIT_REACHED")
