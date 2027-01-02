package com.zoonk.schools.app

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.attendance.attendanceEntries
import com.zoonk.schools.classes.ClassesScreen
import com.zoonk.schools.classes.classesEntries
import com.zoonk.schools.data.PeopleHere
import com.zoonk.schools.family.FamilyWrite
import com.zoonk.schools.family.familyEntries
import com.zoonk.schools.messages.TalksScreen
import com.zoonk.schools.messages.messagesEntries
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.PlaceRoot
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.room.roomEntries
import com.zoonk.schools.student.marks.MarksPlace
import com.zoonk.schools.student.studentEntries
import com.zoonk.schools.student.subjects.SubjectsScreen
import com.zoonk.schools.student.today.StudentDay
import com.zoonk.schools.tests.testsEntries
import com.zoonk.schools.today.TodayScreen
import com.zoonk.schools.today.townEntries
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.writing.WriteMenu
import com.zoonk.schools.writing.writingEntries

/** Every page of the app. A module adds its own with one line here, and a place's first page in its branch. */
internal fun schoolEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
): (NavKey) -> NavEntry<NavKey> =
    entryProvider {
        val family = familyOnToday(app, navigator)
        entry<PlaceRoot> { root ->
            when (root.place) {
                Place.Today -> {
                    val bill: (@Composable (isAlone: Boolean) -> Unit)? =
                        if (LocalPeopleHere.current.school?.onlyPays == true) {
                            { isAlone -> Bill(isAlone) }
                        } else {
                            null
                        }
                    TodayScreen(app.today, app.attendance, navigator, family, bill) { StudentDay(it, app, navigator) }
                }

                Place.School -> {
                    SchoolIndex(app, navigator)
                }

                Place.Library -> {
                    LibraryIndex(app)
                }

                Place.Results -> {
                    ResultsIndex()
                }

                Place.Classes -> {
                    ClassesScreen(app, navigator)
                }

                Place.Messages -> {
                    TalksScreen(
                        app,
                        schoolsHere(),
                        actions = { children ->
                            WriteMenu(app, navigator) { FamilyWrite(app, children, navigator::openTalk) }
                        },
                    ) {
                        // What went to many is a page of who read it, and never a talk.
                        if (it.audience == null) navigator.openTalk(it.id) else navigator.open(SentMessagePage(it.id))
                    }
                }

                Place.Subjects -> {
                    SubjectsScreen(app.students, navigator)
                }

                Place.Marks -> {
                    MarksPlace(app.students, navigator)
                }
            }
        }
        townEntries(app, navigator)
        attendanceEntries(app, navigator)
        classesEntries(app, navigator, navigator::openTalk)
        roomEntries(app, navigator)
        testsEntries(app, navigator)
        writingEntries(app, navigator, navigator::openTalk)
        studentEntries(app, navigator)
        messagesEntries(app, navigator, askedInTalk(app, navigator))
        familyEntries(app, navigator, navigator::openTalk)
    }

/** The places [here] opens, in the bar's order. One joins with its page, so nothing leads nowhere. */
internal fun placesOf(here: PeopleHere): List<Place> {
    val school = here.school ?: return listOf(Place.Today)
    if (here.current?.kind == WhoAmIOutput.Kind.STUDENT) {
        return listOf(Place.Today, if (here.hasLessons) Place.Subjects else Place.Marks)
    }
    return listOfNotNull(
        Place.Today,
        when {
            school.runsSchool -> Place.School
            "classes" in school.areas && school.kind != WhoAmIOutputSchoolsInner.Kind.NETWORK -> Place.Classes
            else -> null
        },
        Place.Library.takeIf { school.hasLibrary && !school.runsSchool },
        Place.Messages.takeIf {
            here.current
                ?.who
                ?.schools
                ?.any { it.isFamily } == true || (school.keepsRecords && "messages" in school.areas)
        },
        Place.Results.takeIf { "results" in school.areas && school.kind != WhoAmIOutputSchoolsInner.Kind.SOLO },
    )
}

internal val WhoAmIOutputSchoolsInner.runsSchool: Boolean
    get() =
        kind == WhoAmIOutputSchoolsInner.Kind.SCHOOL && "people" in areas &&
            (
                areas["people"] == SchoolAreaAction.CHANGE || areas["classes"] == SchoolAreaAction.CHANGE ||
                    areas["teaching"] != SchoolAreaAction.CHANGE
            )

internal val WhoAmIOutputSchoolsInner.hasLibrary: Boolean
    get() = hasLessons && areas["teaching"] == SchoolAreaAction.CHANGE

internal val WhoAmIOutputSchoolsInner.onlyPays: Boolean
    get() = "money" in areas && areas.keys.all { it == "money" || it == "settings" }
