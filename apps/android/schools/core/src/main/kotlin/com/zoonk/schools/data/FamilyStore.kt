package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.AnnounceAbsenceInput
import com.zoonk.schools.api.models.AnnounceAbsenceOutput
import com.zoonk.schools.api.models.AskForAdultInput
import com.zoonk.schools.api.models.AskForAdultInputAsk
import com.zoonk.schools.api.models.AskForNewContactInput
import com.zoonk.schools.api.models.AskToCorrectAlertInput
import com.zoonk.schools.api.models.ChildPaper
import com.zoonk.schools.api.models.ChooseLanguageInput
import com.zoonk.schools.api.models.OpenReportInput
import com.zoonk.schools.api.models.OpenReportOutput
import com.zoonk.schools.api.models.PrintPapersRequest
import com.zoonk.schools.api.models.ProveNewContactInput
import com.zoonk.schools.api.models.RemoveOwnContactInput
import com.zoonk.schools.api.models.SayAiChoiceInput
import com.zoonk.schools.api.models.SeeAiChoiceInput
import com.zoonk.schools.api.models.SeeAiChoiceOutput
import com.zoonk.schools.api.models.SeeFamilyInput
import com.zoonk.schools.api.models.SeeFamilyOutput
import com.zoonk.schools.api.models.SeeNotesInput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeeShownWritingInput
import com.zoonk.schools.api.models.SeeShownWritingOutput
import com.zoonk.schools.api.models.SeeStudentDaysInput
import com.zoonk.schools.api.models.SeeStudentDaysOutput
import com.zoonk.schools.api.models.SeeTeachersInput
import com.zoonk.schools.api.models.SeeTeachersOutputInner
import com.zoonk.schools.api.models.TakeBackAbsenceInput
import com.zoonk.schools.api.models.WriteToTeacherInput
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import java.util.UUID
import kotlin.time.Duration.Companion.minutes

/** What a family's page about one child shows, besides what their Today already has. */
data class ChildDetails(
    val days: SeeStudentDaysOutput,
    /** What a teacher wrote for the family too. */
    val notes: List<SeeNotesOutputNotesInner>,
    /** What the school shared about how they're doing. Null before anything was. */
    val report: OpenReportOutput?,
    /** The last page they wrote that their teacher showed, while they learn to. Null before one was. */
    val writing: SeeShownWritingOutput? = null,
)

/** What a family keeps about itself for one child, and its yes or no to AI. */
data class FamilyDetails(
    val family: SeeFamilyOutput,
    val ai: SeeAiChoiceOutput,
)

/** A family's own child, asked and changed. Each throws `ApiException`, and [key] is one change's however often it's sent. */
interface FamilyApi {
    suspend fun child(
        session: AuthenticatedSession,
        childId: UUID,
    ): ChildDetails

    suspend fun teachers(
        session: AuthenticatedSession,
        childId: UUID,
    ): List<SeeTeachersOutputInner>

    suspend fun details(
        session: AuthenticatedSession,
        childId: UUID,
    ): FamilyDetails

    /** Whether the school knows, or a person there reads it first since a class has the child today. */
    suspend fun sayAway(
        session: AuthenticatedSession,
        absence: AnnounceAbsenceInput,
        key: UUID,
    ): AnnounceAbsenceOutput.Next

    /** The child comes after all, on the days said once. */
    suspend fun takeBackAbsence(
        session: AuthenticatedSession,
        absence: TakeBackAbsenceInput,
        key: UUID,
    )

    /** What the school shared, as the paper another school asks for. */
    suspend fun reportCard(
        session: AuthenticatedSession,
        childId: UUID,
    ): ByteArray

    /** The copy its talk opens by. */
    suspend fun writeToTeacher(
        session: AuthenticatedSession,
        message: WriteToTeacherInput,
        key: UUID,
    ): UUID

    suspend fun removeContact(
        session: AuthenticatedSession,
        contact: RemoveOwnContactInput,
    )

    /** Where the code went, partly hidden. */
    suspend fun askNewContact(
        session: AuthenticatedSession,
        contact: AskForNewContactInput,
    ): String

    suspend fun proveNewContact(
        session: AuthenticatedSession,
        proof: ProveNewContactInput,
    )

    suspend fun askForAdult(
        session: AuthenticatedSession,
        asked: AskForAdultInput,
        key: UUID,
    )

    suspend fun chooseLanguage(
        session: AuthenticatedSession,
        choice: ChooseLanguageInput,
    )

    suspend fun correctAlert(
        session: AuthenticatedSession,
        words: AskToCorrectAlertInput,
        key: UUID,
    )

    suspend fun sayAi(
        session: AuthenticatedSession,
        choice: SayAiChoiceInput,
    )
}

class LiveFamilyApi(
    private val api: SchoolsClients,
) : FamilyApi {
    override suspend fun child(
        session: AuthenticatedSession,
        childId: UUID,
    ): ChildDetails =
        coroutineScope {
            val days = async { api.ask(session) { attendance.seeStudentDays(SeeStudentDaysInput(childId)) }.data }
            val written = async { api.ask(session) { notes.seeNotes(SeeNotesInput(childId)) }.data.notes }
            val shared = async { api.ask(session) { tasks.openReport(OpenReportInput(childId)) }.data }
            val writing = async { api.ask(session) { learning.seeShownWriting(SeeShownWritingInput(childId)) }.data }
            ChildDetails(days.await(), written.await(), shared.await(), writing.await())
        }

    override suspend fun teachers(
        session: AuthenticatedSession,
        childId: UUID,
    ): List<SeeTeachersOutputInner> = api.ask(session) { messages.seeTeachers(SeeTeachersInput(childId)) }.data

    override suspend fun reportCard(
        session: AuthenticatedSession,
        childId: UUID,
    ): ByteArray = api.ask(session) { account.printPapers(PrintPapersRequest.ChildPaperValue(ChildPaper(childId))) }.use { it.bytes() }

    override suspend fun details(
        session: AuthenticatedSession,
        childId: UUID,
    ): FamilyDetails =
        coroutineScope {
            val ai = async { api.ask(session) { people.seeAiChoice(SeeAiChoiceInput(childId)) }.data }
            FamilyDetails(api.ask(session) { people.seeFamily(SeeFamilyInput(childId)) }.data, ai.await())
        }

    override suspend fun sayAway(
        session: AuthenticatedSession,
        absence: AnnounceAbsenceInput,
        key: UUID,
    ): AnnounceAbsenceOutput.Next = api.ask(session) { attendance.announceAbsence(absence, key) }.data.next

    override suspend fun takeBackAbsence(
        session: AuthenticatedSession,
        absence: TakeBackAbsenceInput,
        key: UUID,
    ) {
        api.ask(session) { attendance.takeBackAbsence(absence, key) }
    }

    override suspend fun writeToTeacher(
        session: AuthenticatedSession,
        message: WriteToTeacherInput,
        key: UUID,
    ): UUID = UUID.fromString(api.ask(session) { messages.writeToTeacher(message, key) }.data.deliveryId)

    override suspend fun removeContact(
        session: AuthenticatedSession,
        contact: RemoveOwnContactInput,
    ) {
        api.ask(session) { people.removeOwnContact(contact) }
    }

    override suspend fun askNewContact(
        session: AuthenticatedSession,
        contact: AskForNewContactInput,
    ): String = api.ask(session) { tasks.askForNewContact(contact) }.data.sentTo

    override suspend fun proveNewContact(
        session: AuthenticatedSession,
        proof: ProveNewContactInput,
    ) {
        api.ask(session) { tasks.proveNewContact(proof) }
    }

    override suspend fun askForAdult(
        session: AuthenticatedSession,
        asked: AskForAdultInput,
        key: UUID,
    ) {
        api.ask(session) { people.askForAdult(asked, key) }
    }

    override suspend fun chooseLanguage(
        session: AuthenticatedSession,
        choice: ChooseLanguageInput,
    ) {
        api.ask(session) { people.chooseLanguage(choice) }
    }

    override suspend fun correctAlert(
        session: AuthenticatedSession,
        words: AskToCorrectAlertInput,
        key: UUID,
    ) {
        api.ask(session) { people.askToCorrectAlert(words, key) }
    }

    override suspend fun sayAi(
        session: AuthenticatedSession,
        choice: SayAiChoiceInput,
    ) {
        api.ask(session) { people.sayAiChoice(choice) }
    }
}

class FamilyStore(
    private val api: FamilyApi,
    private val cache: AppCache,
) {
    private val children: KeyedResources<UUID, ChildDetails> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Family), maxAge = FRESH) { session, id -> api.child(session!!, id) }

    private val taughtBy: KeyedResources<UUID, List<SeeTeachersOutputInner>> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Family), maxAge = FRESH) { session, id -> api.teachers(session!!, id) }

    fun teachers(id: UUID): Resource<List<SeeTeachersOutputInner>> = taughtBy[id]

    private val kept: KeyedResources<UUID, FamilyDetails> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Family), maxAge = FRESH) { session, id -> api.details(session!!, id) }

    fun child(id: UUID): Resource<ChildDetails> = children[id]

    fun details(childId: UUID): Resource<FamilyDetails> = kept[childId]

    suspend fun reportCard(childId: UUID): MutationResult<ByteArray> = cache.request(shows = null) { api.reportCard(it, childId) }

    /** The day says it too, and a message that asked about it may be answered. */
    suspend fun sayAway(
        absence: AnnounceAbsenceInput,
        key: UUID,
    ) = change(also = setOf(SchoolDomain.Messages)) { api.sayAway(it, absence, key) }

    suspend fun takeBackAbsence(
        absence: TakeBackAbsenceInput,
        key: UUID,
    ) = change(also = setOf(SchoolDomain.Messages)) { api.takeBackAbsence(it, absence, key) }

    suspend fun writeToTeacher(
        childId: UUID,
        teacherId: UUID,
        words: String,
        key: UUID,
    ): MutationResult<UUID> =
        cache.mutate(invalidating = setOf(SchoolDomain.Messages)) {
            api.writeToTeacher(it, WriteToTeacherInput(personId = childId, teacherId = teacherId, words = words), key)
        }

    suspend fun removeContact(
        childId: UUID,
        contactId: UUID,
    ) = change { api.removeContact(it, RemoveOwnContactInput(personId = childId, contactId = contactId)) }

    /** Asks for a code only, so nothing here is read again. */
    suspend fun askNewContact(
        childId: UUID,
        address: String,
    ): MutationResult<String> = cache.request { api.askNewContact(it, AskForNewContactInput(personId = childId, address = address)) }

    suspend fun proveNewContact(
        childId: UUID,
        address: String,
        code: String,
    ) = change { api.proveNewContact(it, ProveNewContactInput(personId = childId, address = address, code = code)) }

    suspend fun askForAdult(
        childId: UUID,
        ask: AskForAdultInputAsk,
        key: UUID,
    ) = change { api.askForAdult(it, AskForAdultInput(personId = childId, ask = ask), key) }

    suspend fun chooseLanguage(
        childId: UUID,
        language: ChooseLanguageInput.Language,
    ) = change(also = setOf(SchoolDomain.Messages)) { api.chooseLanguage(it, ChooseLanguageInput(personId = childId, language = language)) }

    /** Null takes back what they asked. */
    suspend fun correctAlert(
        childId: UUID,
        words: String?,
        key: UUID,
    ) = change { api.correctAlert(it, AskToCorrectAlertInput(personId = childId, words = words), key) }

    suspend fun sayAi(
        childId: UUID,
        mayUse: Boolean,
    ) = change { api.sayAi(it, SayAiChoiceInput(personId = childId, mayUse = mayUse)) }

    private suspend fun <T> change(
        also: Set<SchoolDomain> = emptySet(),
        write: suspend (AuthenticatedSession) -> T,
    ): MutationResult<T> = cache.mutate(invalidating = also + SchoolDomain.Family, write = write)

    private companion object {
        val FRESH = 1.minutes
    }
}
