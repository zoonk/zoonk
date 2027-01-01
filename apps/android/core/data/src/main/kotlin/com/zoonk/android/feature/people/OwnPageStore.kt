package com.zoonk.android.feature.people

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.api.models.InterestSuggestion
import com.zoonk.api.models.OwnAddresses
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnShare
import com.zoonk.api.models.PageMission
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID

/** How a CV's reading started. */
sealed interface CvStart {
    data class Reading(
        val generationId: String,
    ) : CvStart

    /** Too many files for one day. */
    data object Limited : CvStart

    data object Failed : CvStart
}

/** A work code's answer: its id goes back with the code. */
sealed interface WorkCode {
    data class Sent(
        val id: UUID,
    ) : WorkCode

    data class Refused(
        val outcome: PageOutcome,
    ) : WorkCode
}

/**
 * Whether it's the code of where [page] opens now. A name that changed leaves the old code here while the new one can't be
 * read; one read since says it better than a page that wasn't.
 */
fun OwnShare.isFor(
    page: OwnPage,
    read: LoadState<Unit>,
): Boolean {
    val addresses = page.addresses ?: return false
    val open = if (addresses.siteState == OwnAddresses.SiteState.READY) addresses.site ?: addresses.page else addresses.page
    return address.url == open.url || read is LoadState.Loaded
}

/** The learner's own page. Every change is saved in the order it was made, and answered with the whole page. */
class OwnPageStore(
    private val api: OwnPageApi,
    private val cache: AppCache,
) {
    val page: Resource<OwnPage> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.OwnPage, DataDomain.UserSession, DataDomain.UserSubscription)) { session ->
            session?.let { api.page(it) }
        }

    val share: Resource<OwnShare> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.OwnPage, DataDomain.UserSession, DataDomain.UserSubscription)) { session ->
            session?.let { api.share(it) }
        }

    val interestSuggestions: Resource<List<InterestSuggestion>> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.OwnPage, DataDomain.LearningProfile), isEmpty = { it.isEmpty() }) { session ->
            session?.let { api.interestSuggestions(it) }
        }

    val mission: Resource<PageMission> =
        cache.resource(
            Audience.SignedIn,
            setOf(DataDomain.OwnPage, DataDomain.UserProgress),
        ) { session -> session?.let { api.mission(it) } }

    /** One change on its way, told from another that does the same, and whose page it's for. */
    class Pending internal constructor(
        val edit: PageEdit,
        internal val session: AuthenticatedSession,
    ) {
        internal val isSaved = CompletableDeferred<Boolean>()
    }

    private val pending = MutableStateFlow<List<Pending>>(emptyList())

    /** What's on its way, over what's saved: a screen shows [page] with these on it. */
    val edits: StateFlow<List<Pending>> = pending.asStateFlow()

    private val turn = Mutex()

    /**
     * With [edit] it shows at once, and goes back if it doesn't save. It's for the page of whoever made it: one still waiting
     * its turn when another account takes over is dropped.
     */
    suspend fun change(
        change: PageChange,
        edit: PageEdit? = null,
    ): PageOutcome =
        cache.save {
            val session = cache.session.current ?: return@save PageOutcome.Failed
            val held = edit?.let { Pending(it, session) }
            // What another account left behind never shows over this one's page.
            pending.update { edits -> edits.filter { it.session == session } + listOfNotNull(held) }
            var outcome: PageOutcome = PageOutcome.Failed
            try {
                turn.withLock {
                    if (cache.session.current == session) {
                        val saved = write(change)
                        if (saved is MutationResult.Done) cache.session.showPhoto(session, saved.value.page.photoUrl)
                        outcome = saved.pageOutcome()
                    }
                }
                outcome
            } finally {
                // The page saved with it already shows it, so nothing blinks between the two.
                pending.update { edits -> edits.filter { it !== held } }
                held?.isSaved?.complete(outcome == PageOutcome.Saved)
                // One whose answer was lost may have saved all the same.
                if (outcome == PageOutcome.Failed && cache.session.current == session) page.invalidate()
            }
        }

    /** Waits for every change shown before it's saved, one made meanwhile too. False when any of them didn't save. */
    suspend fun untilSaved(): Boolean {
        while (true) {
            val held = pending.value.ifEmpty { return true }
            if (!held.map { it.isSaved.await() }.all { it }) return false
        }
    }

    private suspend fun write(change: PageChange): PageWrite =
        cache.mutate(
            invalidating = change.domains(),
            replacing = { listOf(page.replacing(it.page)) },
            explained = { it.pageOutcome() != PageOutcome.Failed },
        ) { session -> api.change(session, change) }

    /** Their photo is their account's everywhere, and every other change can finish a step of Learn's row. */
    private fun PageChange.domains(): Set<DataDomain> =
        if (this is PageChange.Picture && projectId == null) {
            setOf(DataDomain.OwnPage, DataDomain.UserSession)
        } else {
            setOf(DataDomain.OwnPage)
        }

    suspend fun readCv(file: PickedFile): CvStart {
        val result =
            cache.request(explained = { it.pageOutcome() == PageOutcome.Limited }) { session -> api.importCv(session, file) }
        return when (result) {
            is MutationResult.Done -> CvStart.Reading(result.value)
            is MutationResult.Failed -> if (result.pageOutcome() == PageOutcome.Limited) CvStart.Limited else CvStart.Failed
            MutationResult.Obsolete -> CvStart.Failed
        }
    }

    suspend fun askWorkCode(
        roleId: UUID,
        email: String,
    ): WorkCode {
        val result =
            cache.request(explained = { it.pageOutcome() != PageOutcome.Failed }) { session -> api.askWorkCode(session, roleId, email) }
        return when (result) {
            is MutationResult.Done -> WorkCode.Sent(result.value)
            is MutationResult.Failed -> WorkCode.Refused(result.workCodeOutcome())
            MutationResult.Obsolete -> WorkCode.Refused(PageOutcome.Failed)
        }
    }

    /** An address that can't be one is answered as one at another company: it isn't theirs there. */
    private fun MutationResult.Failed.workCodeOutcome() = if (status == BAD_REQUEST) PageOutcome.NotWorkEmail else pageOutcome()

    /** Whether it was asked: the page says so from then on. */
    suspend fun askForReview(): Boolean =
        cache.mutate(invalidating = setOf(DataDomain.OwnPage)) { api.askForReview(it) } is MutationResult.Done

    /** Whether it was saved. Learn stops offering it for good. */
    suspend fun skipMission(): Boolean =
        cache.mutate(
            invalidating = setOf(DataDomain.OwnPage),
            shows = ShownFailure.ChangeNotSaved,
        ) { api.skipMission(it) } is MutationResult.Done

    private companion object {
        const val BAD_REQUEST = 400
    }
}
