package com.zoonk.schools.app

import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.attendance.attendanceEntries
import com.zoonk.schools.classes.ClassesScreen
import com.zoonk.schools.classes.classesEntries
import com.zoonk.schools.data.PeopleHere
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
                    TodayScreen(app.today, app.attendance, navigator, family) { StudentDay(it, app, navigator) }
                }

                Place.Classes -> {
                    ClassesScreen(app.classes, navigator)
                }

                Place.Messages -> {
                    TalksScreen(app.talks, schoolsHere(), actions = { WriteMenu(app, navigator) }) {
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
internal fun placesOf(here: PeopleHere): List<Place> =
    listOfNotNull(
        Place.Today,
        (if (here.hasLessons) Place.Subjects else Place.Marks).takeIf { here.current?.kind == WhoAmIOutput.Kind.STUDENT },
        // A town's office has its schools on Today, and the classes are each school's.
        Place.Classes.takeIf { here.school?.run { "classes" in areas && kind != WhoAmIOutputSchoolsInner.Kind.NETWORK } ?: false },
        // A family has them everywhere, and the staff where the school keeps families.
        Place.Messages.takeIf { here.school?.run { isFamily || "messages" in areas } ?: false },
    )
