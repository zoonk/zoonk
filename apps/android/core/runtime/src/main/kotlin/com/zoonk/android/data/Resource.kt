package com.zoonk.android.data

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/**
 * Call it on the main thread. Fetches run in the app scope, so leaving a screen doesn't cancel
 * them. A screen collects [shown] through [collectShown]; collecting counts as viewing.
 */
class Resource<T : Any> internal constructor(
    val audience: Audience,
    val domains: Set<CacheDomain>,
    private val maxAge: Duration,
    internal val session: SessionSource,
    private val scope: CoroutineScope,
    private val timeSource: TimeSource,
    private val isEmpty: (T) -> Boolean,
    private val needs: (T) -> Unit,
    private val fetch: suspend (AuthenticatedSession?) -> T?,
) {
    private val stored = MutableStateFlow<LoadState<T>>(LoadState.Idle)
    private val refreshing = MutableStateFlow(false)
    private val fresh = MutableStateFlow<LoadState<Unit>>(LoadState.Idle)
    internal var owner: AuthenticatedSession? = if (audience == Audience.Everyone) null else session.current
        private set
    private var loadedAt: TimeMark? = null
    private var isInvalidated = false
    private var request: Deferred<Unit>? = null
    private var viewers = 0

    val state: StateFlow<LoadState<T>> = stored.asStateFlow()
    val isRefreshing: StateFlow<Boolean> = refreshing.asStateFlow()
    val freshState: StateFlow<LoadState<Unit>> = fresh.asStateFlow()

    /** Each collection loads it when it's empty or stale; collectors other than this one don't count as viewing. */
    val shown: Flow<LoadState<T>> =
        flow {
            viewers++
            try {
                scope.launch { load() }
                emitAll(stored)
            } finally {
                viewers--
            }
        }

    /** Bumps whenever the value changes, so an appended page can check nothing replaced it meanwhile. */
    var revision by mutableIntStateOf(0)
        private set

    suspend fun load() {
        followSession()
        if (!canRequest || (stored.value.hasContent && !isStale)) return
        run()
    }

    /** Loads even when fresh, keeping what's shown. */
    suspend fun refresh() {
        followSession()
        if (!canRequest) return
        run()
    }

    /**
     * Marks it stale: refetched now if a screen shows it, otherwise on its next [load]. A read on its
     * way may predate the write, so it's dropped, and a call waiting for it waits for a new read. A
     * write can bring back what wasn't found (a moved challenge's Undo), so a not-found is dropped.
     * Without [rereadsWhileShown], a screen showing it keeps what it shows until it's opened again.
     */
    fun invalidate(rereadsWhileShown: Boolean = true) {
        isInvalidated = true
        fresh.value = LoadState.Idle
        if (request == null && stored.value == LoadState.Idle) return
        cancelRequest()
        if (stored.value == LoadState.Failed(ApiError.NotFound)) {
            stored.value = LoadState.Idle
            revision++
        }
        if (rereadsWhileShown && isShown && canRequest) scope.launch { run() }
    }

    /**
     * Doesn't count as fresh, unlike [replace]. A read on its way may predate the change and undo it, so another takes its
     * place, for whoever waits for it too.
     */
    fun update(transform: (T) -> T) {
        val older = request
        (stored.value as? LoadState.Loaded)?.let {
            stored.value = shownState(transform(it.value))
            revision++
        }
        if (older != null) {
            start()
            older.cancel()
        }
    }

    /** What the device kept from before: shown while there's nothing else, and never fresh, so it's still asked for. */
    fun offer(value: T) {
        followSession()
        if (!canRequest || stored.value.hasContent) return
        stored.value = shownState(value)
        revision++
    }

    /** For a response carrying the whole new value: it counts as fresh and an older read in flight can't land. */
    fun replace(value: T) {
        followSession()
        val failed = runCatching { needs(value) }.exceptionOrNull()?.let { LoadState.Failed(it.toApiError()) }
        cancelRequest {
            stored.value = failed ?: shownState(value)
            loadedAt = timeSource.markNow()
            isInvalidated = false
            fresh.value = failed ?: LoadState.Loaded(Unit)
            revision++
        }
    }

    fun replacing(value: T) = Replacement(this) { replace(value) }

    fun followSession() {
        if (audience == Audience.Everyone || owner == session.current) return
        cancelRequest {
            owner = session.current
            stored.value = LoadState.Idle
            loadedAt = null
            isInvalidated = false
            fresh.value = LoadState.Idle
            revision++
        }
        if (isShown && canRequest) scope.launch { run() }
    }

    internal val isShown get() = viewers > 0
    private val canRequest get() = audience != Audience.SignedIn || owner != null
    private val isStale get() = isInvalidated || loadedAt?.let { it.elapsedNow() > maxAge } ?: true

    private fun shownState(value: T?): LoadState<T> = value?.takeUnless(isEmpty)?.let { LoadState.Loaded(it) } ?: LoadState.Empty

    private suspend fun run() {
        val shown = revision
        val pending = request ?: start()
        try {
            pending.await()
        } catch (e: CancellationException) {
            // Only this caller's own cancellation propagates. A dropped request makes it wait for a new
            // read instead, unless a newer value (a replace, another session's) already settled it.
            currentCoroutineContext().ensureActive()
            if (request !== pending && (request != null || revision == shown)) run()
        }
    }

    private fun start(): Deferred<Unit> {
        val owner = owner
        fresh.value = LoadState.Loading
        if (stored.value.hasContent) refreshing.value = true else stored.value = LoadState.Loading
        lateinit var deferred: Deferred<Unit>
        // Lazy, so a fetch that answers without suspending finds itself as the request.
        deferred =
            scope.async(start = CoroutineStart.LAZY) {
                val result =
                    try {
                        Result.success(fetch(owner)?.also(needs))
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        Result.failure(e)
                    }
                finish(deferred, owner, result)
            }
        request = deferred
        deferred.start()
        return deferred
    }

    private suspend fun finish(
        deferred: Deferred<Unit>,
        owner: AuthenticatedSession?,
        result: Result<T?>,
    ) {
        if (request !== deferred) return
        request = null
        refreshing.value = false
        if (audience != Audience.Everyone && owner != session.current) {
            followSession()
            return
        }
        val value = result.getOrElse { return fail(it, owner) }
        stored.value = shownState(value)
        loadedAt = timeSource.markNow()
        isInvalidated = false
        fresh.value = LoadState.Loaded(Unit)
        revision++
    }

    private suspend fun fail(
        cause: Throwable,
        owner: AuthenticatedSession?,
    ) {
        val error = cause.toApiError()
        fresh.value = LoadState.Failed(error)
        when (error) {
            ApiError.Unauthorized -> {
                stored.value = LoadState.Idle
                revision++
                owner?.let { session.expire(it) }
            }

            ApiError.NotFound -> {
                stored.value = LoadState.Failed(error)
                revision++
            }

            ApiError.Network, ApiError.Unavailable, ApiError.UpdateNeeded -> {
                if (!stored.value.hasContent) {
                    stored.value = LoadState.Failed(error)
                    if (isShown) ShownFailures.report(ShownFailure.ContentNotLoaded, cause)
                }
            }
        }
    }

    // On Main.immediate, a caller awaiting the request resumes inside cancel() and one awaiting [isRefreshing] inside its
    // set, so both run after [change]: a replace's or a session's new revision then ends their wait instead of starting
    // another read.
    // https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines/-main-coroutine-dispatcher/immediate.html
    private inline fun cancelRequest(change: () -> Unit = {}) {
        val cancelled = request
        request = null
        change()
        refreshing.value = false
        if (stored.value == LoadState.Loading) stored.value = LoadState.Idle
        cancelled?.cancel()
    }
}

@Suppress("StateFlowValueCalledInComposition") // Only the first frame's state, as for a StateFlow.
@Composable
fun <T : Any> Resource<T>.collectShown(): State<LoadState<T>> {
    LocalPageReads.current?.Follow(freshState.collectAsStateWithLifecycle())
    return shown.collectAsStateWithLifecycle(state.value)
}

/**
 * Appends the page [read] answers for the list's [cursor]. A list read again or changed meanwhile is asked for its next
 * page again, from where it ends now, for the session that has it then. False when it didn't load, so the list offers to try
 * again; a null page has nothing to append.
 */
suspend fun <T : Any> Resource<T>.appendNext(
    cursor: (T) -> String?,
    read: suspend (session: AuthenticatedSession?, cursor: String) -> T?,
    append: (shown: T, next: T) -> T,
): Boolean {
    while (true) {
        followSession()
        val from = state.value.value?.let(cursor) ?: return true
        val asked = revision
        val reader = owner
        val next =
            try {
                read(reader, from) ?: return true
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized && reader != null) session.expire(reader)
                return false
            }
        // A read of the list on its way would land without this page, so the page waits for it.
        isRefreshing.first { !it }
        followSession()
        if (revision == asked) {
            update { append(it, next) }
            return true
        }
    }
}

class Replacement(
    val resource: Resource<*>,
    internal val apply: () -> Unit,
)
