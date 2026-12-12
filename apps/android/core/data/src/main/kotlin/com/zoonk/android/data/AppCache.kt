package com.zoonk.android.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.serialization.json.JsonElement
import java.lang.ref.WeakReference
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TimeSource

/** Call it on the main thread; [scope] is the app scope on `Dispatchers.Main.immediate`. */
class AppCache(
    val session: SessionSource,
    internal val scope: CoroutineScope,
    private val timeSource: TimeSource = TimeSource.Monotonic,
) {
    private val resources = mutableListOf<WeakReference<Resource<*>>>()
    private val keyedReads = mutableListOf<WeakReference<KeyedResources<*, *>>>()

    /** A fetch returning null shows [LoadState.Empty], as a value matching [isEmpty] does. */
    fun <T : Any> resource(
        audience: Audience,
        domains: Set<DataDomain> = emptySet(),
        maxAge: Duration = DEFAULT_MAX_AGE,
        isEmpty: (T) -> Boolean = { false },
        fetch: suspend (AuthenticatedSession?) -> T?,
    ): Resource<T> {
        val resource = Resource(audience, domains, maxAge, session, scope, timeSource, isEmpty, fetch)
        resources.removeAll { it.get() == null }
        resources += WeakReference(resource)
        return resource
    }

    /**
     * Keeps every key a screen shows plus the [recentLimit] most recently used others;
     * [releaseInactive] drops the rest, which load again when opened.
     */
    fun <K, T : Any> keyed(
        audience: Audience,
        domains: Set<DataDomain> = emptySet(),
        maxAge: Duration = DEFAULT_MAX_AGE,
        recentLimit: Int = 8,
        isEmpty: (T) -> Boolean = { false },
        fetch: suspend (AuthenticatedSession?, K) -> T?,
    ): KeyedResources<K, T> {
        val keyed =
            KeyedResources<K, T>(recentLimit) { key ->
                resource(audience, domains, maxAge, isEmpty) { session -> fetch(session, key) }
            }
        keyedReads.removeAll { it.get() == null }
        keyedReads += WeakReference(keyed)
        return keyed
    }

    /** Resources on screen refetch now, the others when next shown. */
    fun invalidate(
        domains: Set<DataDomain>,
        except: Set<Resource<*>> = emptySet(),
    ) {
        live().filter { it !in except && it.domains.any(domains::contains) }.forEach { it.invalidate() }
    }

    fun followSession() {
        live().forEach { it.followSession() }
    }

    fun releaseInactive() {
        keyedReads.mapNotNull { it.get() }.forEach { it.releaseInactive() }
    }

    /** The store owns the whole save, including queue waits and local updates. Only the wait belongs to the screen. */
    internal suspend fun <T> save(block: suspend () -> T): T {
        val result = scope.async(start = CoroutineStart.UNDISPATCHED) { block() }.await()
        currentCoroutineContext().ensureActive()
        return result
    }

    /**
     * After success it applies [replacing]'s values, then revalidates every other resource reading
     * [invalidating]. [MutationResult.Obsolete] when there's no session or it changed during the
     * write; `Unauthorized` signs that session out. Leaving the screen cancels only its wait.
     *
     * A failure is reported as what the learner is shown ([shows]; null for a write whose failure shows nothing), unless
     * the screen explains it ([explained], such as a refusal it names).
     */
    suspend fun <T> mutate(
        invalidating: Set<DataDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        shows: ShownFailure? = ShownFailure.ChangeNotSaved,
        explained: (MutationResult.Failed) -> Boolean = { false },
        write: suspend (AuthenticatedSession) -> T,
    ): MutationResult<T> = save { request(invalidating, replacing, shows, explained, write) }

    /** A read or start stops with its caller. Inside [save], that caller is the store. */
    suspend fun <T> request(
        invalidating: Set<DataDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        shows: ShownFailure? = ShownFailure.ChangeNotSaved,
        explained: (MutationResult.Failed) -> Boolean = { false },
        write: suspend (AuthenticatedSession) -> T,
    ): MutationResult<T> {
        currentCoroutineContext().ensureActive()
        val identity = session.current ?: return MutationResult.Obsolete
        return try {
            val value = write(identity)
            currentCoroutineContext().ensureActive()
            if (session.current != identity) return MutationResult.Obsolete
            val replacements = replacing(value)
            replacements.forEach { it.apply() }
            invalidate(invalidating, except = replacements.map { it.resource }.toSet())
            MutationResult.Done(value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive()
            val error = e.toApiError()
            if (error == ApiError.Unauthorized && session.current == identity) session.expire(identity)
            if (error == ApiError.Unauthorized || session.current != identity) {
                MutationResult.Obsolete
            } else {
                val refusal = e as? ApiException
                MutationResult.Failed(error, refusal?.code, refusal?.status, refusal?.details).also { failed ->
                    if (shows != null && !explained(failed)) ShownFailures.report(shows, error, failed.status, failed.code)
                }
            }
        }
    }

    private fun live() = resources.mapNotNull { it.get() }

    companion object {
        val DEFAULT_MAX_AGE = 5.minutes
    }
}

sealed interface MutationResult<out T> {
    data class Done<T>(
        val value: T,
    ) : MutationResult<T>

    /** [code], [status] and [details] are the API's refusal, as [ApiException] carries them. */
    data class Failed(
        val error: ApiError,
        val code: String? = null,
        val status: Int? = null,
        val details: JsonElement? = null,
    ) : MutationResult<Nothing>

    /** Another session is current now (or none): change nothing on screen. */
    data object Obsolete : MutationResult<Nothing>
}

class KeyedResources<K, T : Any> internal constructor(
    private val recentLimit: Int,
    private val create: (K) -> Resource<T>,
) {
    private val entries = LinkedHashMap<K, Resource<T>>(16, 0.75f, true)

    operator fun get(key: K): Resource<T> {
        val resource = entries.getOrPut(key) { create(key) }
        // Oldest first; the key just asked for is the newest and never goes.
        val evictable = entries.filter { (k, r) -> k != key && !r.isShown }.keys.toList()
        val inactive = entries.values.count { !it.isShown }
        evictable.take((inactive - recentLimit).coerceAtLeast(0)).forEach(entries::remove)
        return resource
    }

    /** Marks stale every kept read whose key [matches], as [Resource.invalidate] does, for a change to each of them. */
    fun invalidate(matches: (K) -> Boolean) {
        entries.filterKeys(matches).values.forEach { it.invalidate() }
    }

    /** Changes every kept read whose key [matches] in place, as [Resource.update] does. */
    fun update(
        matches: (K) -> Boolean,
        transform: (T) -> T,
    ) {
        entries.filterKeys(matches).values.forEach { it.update(transform) }
    }

    internal fun releaseInactive() {
        entries.values.removeAll { !it.isShown }
    }

    internal val size get() = entries.size
}
