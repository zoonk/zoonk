package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTestsByNumberInput
import com.zoonk.schools.api.models.ListTestsByNumberOutputFound
import com.zoonk.schools.api.models.SeeClassWorkInput
import com.zoonk.schools.api.models.SeeClassWorkOutput
import com.zoonk.schools.api.models.SeePileInput
import com.zoonk.schools.api.models.SeePileOutput
import com.zoonk.schools.api.models.SendTestSheetInput
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.Base64
import java.util.UUID

/** One page of a test this phone read, on its way to the school. */
@Serializable
data class SheetOnPhone(
    val input: SendTestSheetInput,
    /** What was written in its boxes, by question, in Base64. Its marks are in [input], never a picture. */
    val pictures: Map<String, String>,
)

/** [onSaved] is told each time the school has another page. */
class SheetKind(
    private val api: SchoolsClients,
    private val onSaved: () -> Unit,
) : WaitingKind<SheetOnPhone>("sheet", SheetOnPhone.serializer(), R.string.school_tests_not_saved) {
    override suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<SheetOnPhone>,
    ): Sent<SheetOnPhone> {
        val files =
            waiting.content.pictures.map { (questionId, picture) ->
                val body = Base64.getDecoder().decode(picture).toRequestBody("image/webp".toMediaType())
                MultipartBody.Part.createFormData("file", questionId, body)
            }
        api.ask(session) { testSheets.sendTestSheet(UUID.fromString(waiting.key), files, waiting.content.input) }
        onSaved()
        return Sent.Saved
    }
}

/** What a class was given, and a test's pile of answer sheets. */
class TestsStore(
    private val api: SchoolsClients,
    private val cache: AppCache,
    private val kept: KeptThings,
    private val waiting: WaitingChanges,
    private val kind: SheetKind,
) {
    private val works =
        cache.keyed<String, SeeClassWorkOutput>(Audience.SignedIn, setOf(SchoolDomain.Work)) { session, classId ->
            api.ask(session) { work.seeClassWork(SeeClassWorkInput(classId.id())) }.data
        }
    private val piles =
        cache.keyed<String, SeePileOutput>(Audience.SignedIn) { session, assignmentId ->
            api.ask(session) { work.seePile(SeePileInput(assignmentId.id())) }.data?.also { keep(session!!, assignmentId, it) }
        }

    fun work(classId: String): Resource<SeeClassWorkOutput> = works[classId]

    /** Null when it isn't on paper, or isn't theirs to read. */
    fun pile(assignmentId: String): Resource<SeePileOutput> = piles[assignmentId]

    /** The pages of one test read here that the school doesn't have. */
    fun listOnPhone(assignmentId: String): List<SheetOnPhone> =
        waiting.listOwn().mapNotNull { it.content as? SheetOnPhone }.filter { it.input.assignmentId.toString() == assignmentId }

    /** Whether any page of one test is only on this phone. */
    fun isWaiting(assignmentId: String): Flow<Boolean> = waiting.of(kind).map { all -> all.any { it.wasTried && it.isOf(assignmentId) } }

    /** The sheets of one test the school turned down, each with its change's key. */
    fun refused(assignmentId: String): Flow<List<Pair<String, Int>>> =
        waiting.refused.map { all ->
            all.filter { it.place.startsWith("$assignmentId:") }.map { it.key to it.place.split(':')[1].toInt() }
        }

    private fun Waiting<SheetOnPhone>.isOf(assignmentId: String) = place.startsWith("$assignmentId:")

    /** What this phone had of a pile it opened before, to read it in a room with no signal. */
    suspend fun restore(assignmentId: String) {
        val account = cache.session.current?.accountId ?: return
        try {
            val pile = kept.read(pileName(account, assignmentId), SeePileOutput.serializer()).firstOrNull()?.value ?: return
            piles[assignmentId].offer(pile)
        } catch (_: IOException) {
            // The school is asked.
        }
    }

    private suspend fun keep(
        session: AuthenticatedSession,
        assignmentId: String,
        pile: SeePileOutput,
    ) {
        val firstNames = pile.copy(students = pile.students.map { it.copy(name = it.name.copy(full = it.name.kept, short = it.name.kept)) })
        try {
            kept.keep(pileName(session.accountId, assignmentId), session.accountId, SeePileOutput.serializer(), firstNames)
        } catch (_: IOException) {
            // It's read with a signal.
        }
    }

    /** Which test a sheet that got into the pile is from. Null for nobody's here. Throws [com.zoonk.android.data.ApiException]. */
    suspend fun findOther(
        schoolId: String,
        number: Long,
    ): ListTestsByNumberOutputFound? {
        val session = cache.session.current ?: return null
        return api.ask(session) { work.listTestsByNumber(ListTestsByNumberInput(number = number, schoolId = schoolId.id())) }.data.found
    }

    fun send(
        sheet: SheetOnPhone,
        page: Int,
        className: String,
    ) {
        val session = cache.session.current ?: return
        val place = "${sheet.input.assignmentId}:${sheet.input.sheet}:$page"
        waiting.put(kind, session, place, className) { sheet }
    }

    /** The school has another page. A pile being read goes on from its own screen. */
    fun settle() {
        cache.invalidate(setOf(SchoolDomain.Classes, SchoolDomain.Work))
        piles.invalidate(rereadsWhileShown = false) { true }
    }

    private fun pileName(
        account: String,
        assignmentId: String,
    ) = "pile:$account:$assignmentId"

    private fun String.id(): UUID = UUID.fromString(this)
}
