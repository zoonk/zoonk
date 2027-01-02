package com.zoonk.schools.app

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.LocalOpenWork
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.app.LocalSnackbarLayer
import com.zoonk.android.app.OpenWork
import com.zoonk.android.app.SnackbarLayer
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.feature.audio.LessonSounds
import com.zoonk.android.feature.audio.LocalLessonSounds
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.LocalTabRootBar
import com.zoonk.android.ui.scaffold.TabRootBar
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.attendance.WhichIsRight
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.data.SchoolSessionState
import com.zoonk.schools.enter.EnterScreen
import com.zoonk.schools.enter.EnterStep
import com.zoonk.schools.enter.EnterViewModel
import com.zoonk.schools.enter.SchoolLink
import com.zoonk.schools.family.LinkedMessageScreen
import com.zoonk.schools.family.ReportPage
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.PlaceRoot
import com.zoonk.schools.navigation.rememberSchoolNavigator
import com.zoonk.schools.student.buddy.BuddySheet
import com.zoonk.schools.student.study.StudentMenuItems
import com.zoonk.schools.student.study.TalkButton
import com.zoonk.schools.ui.LocalPeopleHere

/**
 * The app for whoever is signed in, or the way in. A person's screens are keyed by their session, so when a phone changes hands
 * nothing of the first one's is left to draw, to go back to or to restore.
 */
@Composable
fun SchoolsApp(
    app: SchoolsContainer,
    link: SchoolLink?,
    onLinkOpened: () -> Unit,
) {
    val state by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = state as? SchoolSessionState.SignedIn
    // The one message a link opened, over whoever's app this is. The link is forgotten as the message closes.
    var message by rememberSaveable { mutableStateOf<String?>(null) }
    // Somebody new is coming in over somebody's app, which it may end.
    var isEntering by rememberSaveable { mutableStateOf(false) }
    var start by remember { mutableStateOf<EnterStep?>(null) }
    var childToOpen by rememberSaveable { mutableStateOf<String?>(null) }
    val enter = { step: EnterStep ->
        start = step
        isEntering = true
    }
    val stopEntering = {
        start = null
        isEntering = false
    }

    LaunchedEffect(link) {
        if (link == null) return@LaunchedEffect
        childToOpen = null
        message = (link as? SchoolLink.Family)?.link
        stopEntering()
        if (link is SchoolLink.Card) enter(EnterStep.Card(link.link))
        onLinkOpened()
    }

    CompositionLocalProvider(
        LocalSnackbarHostState provides rememberWindowSnackbars(app.snackbars),
        LocalSnackbarLayer provides remember { SnackbarLayer() },
        LocalOpenWork provides remember { OpenWork() },
        LocalLessonSounds provides remember(app) { LessonSounds(app.sounds) },
        LocalPrivatePictures provides remember(signedIn?.person?.session) { PrivatePictures(app.images, signedIn?.person?.session) },
    ) {
        Surface(Modifier.fillMaxSize()) {
            val opened = message
            when {
                // A link that just arrived starts afresh, whatever was open.
                state == SchoolSessionState.Restoring || link != null -> {
                    PageLoading()
                }

                isEntering || (signedIn == null && opened == null) -> {
                    // Gone once somebody is in: what a child tapped is never there for the next.
                    OnlyFor("enter") {
                        WayIn(
                            app,
                            start,
                            onDone = {
                                stopEntering()
                                message = null
                            },
                            onLeave =
                                if (signedIn == null && opened == null) {
                                    null
                                } else {
                                    {
                                        stopEntering()
                                        childToOpen = null
                                    }
                                },
                        )
                    }
                }

                opened != null -> {
                    OnlyFor("message") {
                        LinkedMessageScreen(
                            app,
                            opened,
                            onClose = { message = null },
                            onSeeMore = { seen, childId ->
                                childToOpen = childId?.toString()
                                if (signedIn.isFamilyAt(
                                        seen.schoolId,
                                    )
                                ) {
                                    message = null
                                } else {
                                    enter(EnterStep.Family(FamilyProof.Link(opened)))
                                }
                            },
                            onEnded = {
                                message = null
                                enter(EnterStep.Family(FamilyProof.Link(opened)))
                            },
                            onNeedsCode = {
                                message = null
                                enter(EnterStep.FamilyAddress)
                            },
                        )
                    }
                }

                signedIn != null -> {
                    PersonApp(app, signedIn, childToOpen, onChildOpened = { childToOpen = null })
                }
            }
        }
    }
}

private fun SchoolSessionState.SignedIn?.isFamilyAt(schoolId: String): Boolean =
    this
        ?.person
        ?.who
        ?.schools
        .orEmpty()
        .any { it.isFamily && it.id == schoolId }

@Composable
private fun WayIn(
    app: SchoolsContainer,
    start: EnterStep?,
    onDone: () -> Unit,
    onLeave: (() -> Unit)?,
) {
    val model = viewModel { EnterViewModel(app.waysIn, app.sessions, start, createSavedStateHandle()) }
    LaunchedEffect(model.isIn) {
        if (model.isIn) {
            onDone()
            model.taken()
        }
    }
    EnterScreen(model, onLeave)
}

@Composable
private fun PersonApp(
    app: SchoolsContainer,
    signedIn: SchoolSessionState.SignedIn,
    childToOpen: String?,
    onChildOpened: () -> Unit,
) {
    val leaving = rememberLeaving(app, signedIn.person.session)
    var isHelpOpen by rememberSaveable(signedIn.person.session.localId) { mutableStateOf(false) }
    val alarms = rememberAlarms(app, signedIn.person)
    OnlyFor("${signedIn.person.session.localId}:${signedIn.here.school?.id}") {
        val navigator = rememberSchoolNavigator()
        var isPickingBuddy by rememberSaveable { mutableStateOf(false) }
        val isStudent = signedIn.person.kind == WhoAmIOutput.Kind.STUDENT
        val age = signedIn.person.who.age
        val isYoung = isStudent && age != null && age <= 7
        val hasBuddy = isStudent && signedIn.here.hasLessons && (age != null && age < 18)
        val bar =
            remember(app, signedIn, leaving, navigator) {
                if (isStudent) {
                    TabRootBar(
                        // They know whose school it is, so their own face starts the bar and the hand has its other end.
                        title = {
                            AccountMenu(signedIn.person, leaving::sendThenLeave, startsBar = true) { close ->
                                StudentMenuItems(
                                    close,
                                    onPickBuddy = { isPickingBuddy = true }.takeIf { hasBuddy },
                                )
                                if (isYoung && signedIn.here.hasLessons) {
                                    val destination = if (navigator.place == Place.Today) Place.Subjects else Place.Today
                                    DropdownMenuItem(
                                        text = { Text(stringResource(destination.label)) },
                                        onClick = {
                                            close()
                                            navigator.open(PlaceRoot(destination))
                                        },
                                        leadingIcon = { Icon(painterResource(destination.icon), contentDescription = null) },
                                    )
                                }
                            }
                        },
                        actions = { TalkButton(navigator) },
                    )
                } else {
                    TabRootBar(
                        title = { SchoolMenu(signedIn.here, onOpen = app.sessions::switchTo) },
                        actions = {
                            val school = signedIn.here.school
                            if (school != null && school.areas.isNotEmpty() && !school.onlyPays) {
                                StaffActions(app, school, navigator)
                            }
                            AccountMenu(signedIn.person, leaving::sendThenLeave, startsBar = false) { close ->
                                if (school != null) StaffMenu(school, close)
                                if (signedIn.person.who.email != null) HelpItem(close) { isHelpOpen = true }
                            }
                        },
                    )
                }
            }
        LaunchedEffect(childToOpen) {
            if (childToOpen == null) return@LaunchedEffect
            if (signedIn.person.who.schools
                    .any { it.isFamily }
            ) {
                navigator.open(ReportPage(childToOpen))
            }
            onChildOpened()
        }
        val entries = remember(app, navigator) { schoolEntries(app, navigator) }
        CompositionLocalProvider(LocalTabRootBar provides bar, LocalPeopleHere provides signedIn.here) {
            SchoolShell(navigator, placesOf(signedIn.here), isYoung, entries, alarms)
            WhichIsRight(app.attendance)
            if (hasBuddy && isPickingBuddy) BuddySheet(app, onClose = { isPickingBuddy = false })
        }
    }
    signedIn.person.who.email?.takeIf { isHelpOpen }?.let { email ->
        OnlyFor("help") { HelpSheet(app, email, leaving, onDismiss = { isHelpOpen = false }) }
    }
    SaysWhatWasRefused(app.waiting)
    if (leaving.unsent.isNotEmpty()) NotSentYet(leaving.unsent, onStay = leaving::stay, onLogOut = leaving::leave)
}
