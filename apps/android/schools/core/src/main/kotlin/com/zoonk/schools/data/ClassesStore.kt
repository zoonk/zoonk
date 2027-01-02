package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.SchoolsServices
import com.zoonk.schools.api.models.FindPeopleInput
import com.zoonk.schools.api.models.FindPeopleOutputPeopleInner
import com.zoonk.schools.api.models.ListClassesInput
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.ListPeopleInput
import com.zoonk.schools.api.models.ListPeopleOutput
import com.zoonk.schools.api.models.MoveLanguageStudentInput
import com.zoonk.schools.api.models.MoveLanguageStudentOutput
import com.zoonk.schools.api.models.RemoveNoteInput
import com.zoonk.schools.api.models.SaveNoteInput
import com.zoonk.schools.api.models.SeeAlarmsInput
import com.zoonk.schools.api.models.SeeAlarmsOutput
import com.zoonk.schools.api.models.SeeClassInput
import com.zoonk.schools.api.models.SeeClassLearningInput
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeLanguageStudentInput
import com.zoonk.schools.api.models.SeeLanguageStudentOutput
import com.zoonk.schools.api.models.SeeLanguageWeeksInput
import com.zoonk.schools.api.models.SeeLanguageWeeksOutput
import com.zoonk.schools.api.models.SeeNotesInput
import com.zoonk.schools.api.models.SeeNotesOutput
import com.zoonk.schools.api.models.SeePersonInput
import com.zoonk.schools.api.models.SeePersonOutput
import com.zoonk.schools.api.models.SeeStudentDaysInput
import com.zoonk.schools.api.models.SeeStudentDaysOutput
import com.zoonk.schools.api.models.SeeStudentFamilyInput
import com.zoonk.schools.api.models.SeeStudentFamilyOutputInner
import com.zoonk.schools.api.models.SeeStudentLearningInput
import com.zoonk.schools.api.models.SeeStudentLearningOutput
import com.zoonk.schools.api.models.SeeWritingRoadInput
import com.zoonk.schools.api.models.SeeWritingRoadOutput
import com.zoonk.schools.api.models.SetWeeklyMinutesInput
import com.zoonk.schools.api.models.ShowStagesInput
import retrofit2.Response
import java.util.UUID

/** What a teacher opens of a class and of one student. Each part is a read of its own, which its place answers when it's theirs to see. */
class ClassesStore(
    private val api: SchoolsClients,
    private val cache: AppCache,
) {
    private val lists =
        cache.keyed<String, ListClassesOutput>(Audience.SignedIn, setOf(SchoolDomain.Classes)) { session, schoolId ->
            read(session) { classes.listClasses(ListClassesInput(schoolId.id())) }.data
        }
    private val classes =
        cache.keyed<String, SeeClassOutput>(Audience.SignedIn, setOf(SchoolDomain.Classes)) { session, classId ->
            read(session) { classes.seeClass(SeeClassInput(classId.id())) }.data
        }
    private val learning =
        cache.keyed<String, SeeClassLearningOutput>(Audience.SignedIn, setOf(SchoolDomain.Classes)) { session, subjectId ->
            read(session) { learning.seeClassLearning(SeeClassLearningInput(subjectId.id())) }.data
        }
    private val weeks =
        cache.keyed<String, SeeLanguageWeeksOutput>(Audience.SignedIn, setOf(SchoolDomain.Classes)) { session, id ->
            read(session) { learning.seeLanguageWeeks(SeeLanguageWeeksInput(id.id())) }.data
        }
    private val placements =
        cache.keyed<SeeLanguageStudentInput, SeeLanguageStudentOutput>(
            Audience.SignedIn,
            setOf(SchoolDomain.Students),
        ) { session, student ->
            read(session) { learning.seeLanguageStudent(student) }.data
        }

    fun weeks(subjectId: String): Resource<SeeLanguageWeeksOutput> = weeks[subjectId]

    fun placement(student: SeeLanguageStudentInput): Resource<SeeLanguageStudentOutput> = placements[student]

    suspend fun setMinutes(
        input: SetWeeklyMinutesInput,
        key: UUID,
    ): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Classes)) { session ->
            read(session) { teaching.setWeeklyMinutes(input, key) }.data
        }

    suspend fun moveStudent(
        input: MoveLanguageStudentInput,
        key: UUID,
    ): MutationResult<MoveLanguageStudentOutput> =
        cache.mutate(setOf(SchoolDomain.Students)) { session ->
            read(session) { teaching.moveLanguageStudent(input, key) }.data
        }

    private val everybody =
        cache.keyed<ListPeopleInput, ListPeopleOutput>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, asked ->
            read(session) { people.listPeople(asked) }.data
        }
    private val people =
        cache.keyed<String, SeePersonOutput>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, personId ->
            read(session) { people.seePerson(SeePersonInput(personId.id())) }.data
        }
    private val knows =
        cache.keyed<String, SeeStudentLearningOutput>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, personId ->
            read(session) { learning.seeStudentLearning(SeeStudentLearningInput(personId.id())) }.data
        }
    private val roads =
        cache.keyed<String, ChildRoad>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, personId ->
            ChildRoad(read(session) { work.seeWritingRoad(SeeWritingRoadInput(personId.id())) }.data)
        }
    private val days =
        cache.keyed<String, SeeStudentDaysOutput>(Audience.SignedIn, setOf(SchoolDomain.Attendance)) { session, personId ->
            read(session) { attendance.seeStudentDays(SeeStudentDaysInput(personId.id())) }.data
        }
    private val notes =
        cache.keyed<String, SeeNotesOutput>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, personId ->
            read(session) { notes.seeNotes(SeeNotesInput(personId.id())) }.data
        }
    private val families =
        cache.keyed<String, List<SeeStudentFamilyOutputInner>>(Audience.SignedIn, setOf(SchoolDomain.Students)) { session, personId ->
            read(session) { contacts.seeStudentFamily(SeeStudentFamilyInput(personId.id())) }.data
        }

    suspend fun alarms(schoolId: String): MutationResult<SeeAlarmsOutput> =
        cache.request(shows = null) { session ->
            read(session) { attendance.seeAlarms(SeeAlarmsInput(schoolId.id())) }.data
        }

    suspend fun findStudents(
        schoolId: String,
        typed: String,
    ): MutationResult<List<FindPeopleOutputPeopleInner>> =
        cache.request(shows = null) { session ->
            val input = FindPeopleInput(schoolId = schoolId.id(), typed = typed)
            read(session) { people.findPeople(input) }.data.people.filter { it.isStudent && !it.hasLeft && it.classes.isNotEmpty() }
        }

    fun list(schoolId: String): Resource<ListClassesOutput> = lists[schoolId]

    /** The first of a school's students, families or staff, and how many there are of each. */
    fun everybody(
        schoolId: String,
        kind: ListPeopleInput.Kind,
    ): Resource<ListPeopleOutput> = everybody[ListPeopleInput(kind = kind, schoolId = schoolId.id())]

    fun seen(classId: String): Resource<SeeClassOutput> = classes[classId]

    /** How a class is doing in one of its subjects. */
    fun learning(classSubjectId: String): Resource<SeeClassLearningOutput> = learning[classSubjectId]

    fun person(personId: String): Resource<SeePersonOutput> = people[personId]

    fun knows(personId: String): Resource<SeeStudentLearningOutput> = knows[personId]

    fun road(personId: String): Resource<ChildRoad> = roads[personId]

    fun days(personId: String): Resource<SeeStudentDaysOutput> = days[personId]

    fun notes(personId: String): Resource<SeeNotesOutput> = notes[personId]

    fun family(personId: String): Resource<List<SeeStudentFamilyOutputInner>> = families[personId]

    /** Its id, to take it back with. The same [key] is the same note, however often it's sent. */
    suspend fun saveNote(
        note: NewNote,
        key: String,
    ): MutationResult<String> =
        cache.mutate(setOf(SchoolDomain.Students)) { session ->
            val sent = SaveNoteInput(familySees = note.familySees, kind = note.kind, personId = note.personId.id(), words = note.words)
            read(session) { notes.saveNote(sent, key.id()) }.data.id
        }

    /** Lets a child's own family see the page they wrote, or stops it. */
    suspend fun showWriting(
        workId: UUID,
        classSubjectId: UUID,
        isShown: Boolean,
    ): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Students)) { session ->
            read(session) { work.showStages(ShowStagesInput(classSubjectId, isShown, listOf(workId)), UUID.randomUUID()) }
        }

    suspend fun removeNote(
        personId: String,
        noteId: String,
    ): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Students)) { session ->
            read(session) { notes.removeNote(RemoveNoteInput(noteId = noteId.id(), personId = personId.id())) }
        }

    private suspend fun <T> read(
        session: AuthenticatedSession?,
        operation: suspend SchoolsServices.() -> Response<T>,
    ): T = api.ask(session, operation)

    private fun String.id(): UUID = UUID.fromString(this)
}

/** How a child came to write, while they learn to. [road] is null before their first check. */
data class ChildRoad(
    val road: SeeWritingRoadOutput?,
)

/** Something that just happened with a student, for whoever teaches them and, if [familySees], for their family. */
data class NewNote(
    val personId: String,
    val kind: String,
    val words: String,
    val familySees: Boolean,
)
