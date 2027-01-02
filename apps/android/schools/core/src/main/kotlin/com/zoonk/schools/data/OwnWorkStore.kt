package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.HandInInput
import com.zoonk.schools.api.models.KeepDraftInput
import com.zoonk.schools.api.models.ReadPhotoTextInput
import com.zoonk.schools.api.models.RemoveWorkFileInput
import com.zoonk.schools.api.models.SeeHandInInput
import com.zoonk.schools.api.models.SeeHandInOutput
import com.zoonk.schools.api.models.SeeOwnReplyInput
import com.zoonk.schools.api.models.SeeOwnReplyOutput
import com.zoonk.schools.api.models.SendWorkFileInput
import com.zoonk.schools.api.models.SendWorkFileOutput
import com.zoonk.schools.api.models.TakeBackHandInInput
import com.zoonk.schools.api.models.WorkFile
import com.zoonk.schools.files.FileToSend
import kotlinx.serialization.json.JsonObject
import java.util.UUID

/** What a student's page about one thing they were given shows. */
sealed interface OwnWork {
    val title: String

    /** Something to hand in. */
    data class ToHandIn(
        val task: SeeHandInOutput,
    ) : OwnWork {
        override val title get() = task.title
    }

    /** A teacher's words about a lesson or practice they did. */
    data class Replied(
        val reply: SeeOwnReplyOutput,
    ) : OwnWork {
        override val title get() = reply.title
    }
}

interface OwnWorkApi {
    /** Null for one that isn't there, or isn't theirs. */
    suspend fun work(
        session: AuthenticatedSession,
        assignmentId: String,
    ): OwnWork?

    /**
     * What the school has now: [text], or that and what they wrote on another device since. [over] is what it had when it last
     * answered, then what it was sent since with no answer. [pasted] when a piece of it came from somewhere else.
     */
    suspend fun keepDraft(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String,
        over: List<String>,
        pasted: Boolean,
    ): String

    suspend fun send(
        session: AuthenticatedSession,
        assignmentId: String,
        file: FileToSend,
    ): SendWorkFileOutput

    suspend fun remove(
        session: AuthenticatedSession,
        assignmentId: String,
        name: String,
    ): List<WorkFile>

    /** [text] is null where none was asked for. Refused while the school has something newer than [over]. */
    suspend fun handIn(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String?,
        over: List<String>,
        pasted: Boolean,
    )

    suspend fun takeBack(
        session: AuthenticatedSession,
        workId: String,
    )

    /** The words on a photo of their page. Null when it stays a photo, for the teacher to read. */
    suspend fun readPhoto(
        session: AuthenticatedSession,
        workId: String,
        name: String,
    ): String?
}

class LiveOwnWorkApi(
    private val api: SchoolsClients,
) : OwnWorkApi {
    override suspend fun work(
        session: AuthenticatedSession,
        assignmentId: String,
    ): OwnWork? {
        val id = UUID.fromString(assignmentId)
        val task = api.ask(session) { learning.seeHandIn(SeeHandInInput(id)) }.data
        if (task != null) return OwnWork.ToHandIn(task)
        return api.ask(session) { learning.seeOwnReply(SeeOwnReplyInput(id)) }.data?.let(OwnWork::Replied)
    }

    override suspend fun keepDraft(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String,
        over: List<String>,
        pasted: Boolean,
    ): String {
        val input = KeepDraftInput(assignmentId = UUID.fromString(assignmentId), over = over, text = text, pasted = pasted)
        return api.ask(session) { learning.keepDraft(input, UUID.randomUUID()) }.data.text ?: text
    }

    override suspend fun send(
        session: AuthenticatedSession,
        assignmentId: String,
        file: FileToSend,
    ): SendWorkFileOutput =
        api.askSlowly(session) { tasks.sendWorkFile(file.part(), SendWorkFileInput(UUID.fromString(assignmentId))) }.data

    override suspend fun remove(
        session: AuthenticatedSession,
        assignmentId: String,
        name: String,
    ) = api
        .ask(session) { learning.removeWorkFile(RemoveWorkFileInput(UUID.fromString(assignmentId), name), UUID.randomUUID()) }
        .data.files

    override suspend fun handIn(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String?,
        over: List<String>,
        pasted: Boolean,
    ) {
        val input = HandInInput(assignmentId = UUID.fromString(assignmentId), over = over, text = text, pasted = pasted)
        api.ask(session) { learning.handIn(input, UUID.randomUUID()) }
    }

    override suspend fun takeBack(
        session: AuthenticatedSession,
        workId: String,
    ) {
        api.ask(session) { learning.takeBackHandIn(TakeBackHandInInput(UUID.fromString(workId)), UUID.randomUUID()) }
    }

    override suspend fun readPhoto(
        session: AuthenticatedSession,
        workId: String,
        name: String,
    ) = api.askSlowly(session) { tasks.readPhotoText(ReadPhotoTextInput(name, UUID.fromString(workId))) }.data.text
}

/** What students hand in. Every change keeps the page as it was read in step, so opening it again shows what they left. */
class OwnWorkStore(
    private val api: OwnWorkApi,
    private val cache: AppCache,
) {
    private val works =
        cache.keyed<String, OwnWork>(Audience.SignedIn, setOf(SchoolDomain.OwnWork)) { session, assignmentId ->
            api.work(session!!, assignmentId) ?: notThere()
        }

    fun work(assignmentId: String): Resource<OwnWork> = works[assignmentId]

    /** A save and what it changes on the phone, which go on though they left meanwhile. */
    suspend fun <T> save(block: suspend () -> T): T = cache.save(block)

    /** Quiet: the text stays on the phone, sealed, and goes again. [handedIn] says what's there when another device was first. */
    suspend fun keepDraft(
        assignmentId: String,
        text: String,
        over: List<String>,
        pasted: Boolean,
    ): MutationResult<String> {
        val kept =
            cache.mutate(replacing = { now -> kept(assignmentId) { it.copy(text = now) } }, shows = null) {
                api.keepDraft(it, assignmentId, text, over, pasted)
            }
        (kept as? MutationResult.Failed)?.handedIn?.let { now -> works[assignmentId].update { OwnWork.ToHandIn(now) } }
        return kept
    }

    /** What went wrong is said beside the file. */
    suspend fun send(
        assignmentId: String,
        file: FileToSend,
    ): MutationResult<SendWorkFileOutput> =
        cache.mutate(
            replacing = { saved -> kept(assignmentId) { it.copy(files = saved.files, workId = saved.workId) } },
            explained = { true },
        ) { api.send(it, assignmentId, file) }

    suspend fun remove(
        assignmentId: String,
        name: String,
    ): MutationResult<List<WorkFile>> =
        cache.mutate(replacing = { files -> kept(assignmentId) { it.copy(files = files) } }) { api.remove(it, assignmentId, name) }

    suspend fun handIn(
        assignmentId: String,
        text: String?,
        over: List<String>,
        pasted: Boolean,
    ): MutationResult<Unit> =
        cache.mutate(setOf(SchoolDomain.OwnWork), explained = { it.code == "REFUSED" }) {
            api.handIn(it, assignmentId, text, over, pasted)
        }

    suspend fun takeBack(workId: String): MutationResult<Unit> =
        cache.mutate(setOf(SchoolDomain.OwnWork), explained = { it.code == "REFUSED" }) { api.takeBack(it, workId) }

    /** A photo nobody could read is handed in as it is. */
    suspend fun readPhoto(
        workId: String,
        name: String,
    ): PageRead {
        val read = cache.request(shows = null) { api.readPhoto(it, workId, name) }
        return when {
            read is MutationResult.Done -> read.value?.let(PageRead::Words) ?: PageRead.Nothing
            read is MutationResult.Failed && read.code == "TOO_MANY_TRIES" -> PageRead.EnoughForToday
            else -> PageRead.Nothing
        }
    }

    private fun kept(
        assignmentId: String,
        change: (SeeHandInOutput) -> SeeHandInOutput,
    ) = works[assignmentId].let { shown ->
        val now = (shown.state.value as? LoadState.Loaded)?.value as? OwnWork.ToHandIn
        listOfNotNull(now?.let { shown.replacing(OwnWork.ToHandIn(change(it.task))) })
    }
}

/** What the school has, of work another device handed in first. */
val MutationResult.Failed.handedIn: SeeHandInOutput?
    get() = ((details as? JsonObject)?.get("now") as? JsonObject)?.let { ApiJson.decodeFromJsonElement(SeeHandInOutput.serializer(), it) }

/** What came of a photo of a page. */
sealed interface PageRead {
    data class Words(
        val text: String,
    ) : PageRead

    /** Nobody read it, or there was nothing to read. */
    data object Nothing : PageRead

    /** No more pages are read today, so this one is typed or handed in. */
    data object EnoughForToday : PageRead
}
