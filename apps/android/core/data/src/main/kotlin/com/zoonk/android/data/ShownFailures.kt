package com.zoonk.android.data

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

/** One issue per [kind] and [screen], as main groups them; [status] and [code] are the API's answer, when there was one. */
data class ShownFailureReport(
    val kind: String,
    val screen: String,
    val status: Int? = null,
    val code: String? = null,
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
        if (isUnexpected(error, code)) send(failure, status, code)
    }

    fun report(
        failure: ShownFailure,
        cause: Throwable,
    ) = (cause as? ApiException).let { report(failure, cause.toApiError(), it?.status, it?.code) }

    /** For a failure that isn't a request's, such as a run that stopped. */
    fun report(failure: ShownFailure) = send(failure, status = null, code = null)

    private fun send(
        failure: ShownFailure,
        status: Int?,
        code: String?,
    ) {
        reporter?.invoke(ShownFailureReport(failure.kind, screen, status, code))
    }
}

/**
 * Being offline, a session that ended and something that's gone are expected, and so are the API's admission refusals
 * (a limit, Plus, signing up), which every screen that can meet them explains.
 */
fun isUnexpected(
    error: ApiError,
    code: String?,
): Boolean = error == ApiError.Unavailable && code !in ADMISSION_REFUSALS

private val ADMISSION_REFUSALS = setOf("PLUS_REQUIRED", "SIGN_UP_REQUIRED", "SLOW_DOWN", "USAGE_LIMIT_REACHED")
