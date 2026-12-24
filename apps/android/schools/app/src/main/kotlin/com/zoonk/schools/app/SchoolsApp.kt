package com.zoonk.schools.app

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.LocalOpenWork
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.app.LocalSnackbarLayer
import com.zoonk.android.app.OpenWork
import com.zoonk.android.app.SnackbarLayer
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.LocalTabRootBar
import com.zoonk.android.ui.scaffold.TabRootBar
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.attendance.WhichIsRight
import com.zoonk.schools.data.SchoolSessionState
import com.zoonk.schools.enter.EnterScreen
import com.zoonk.schools.enter.EnterViewModel
import com.zoonk.schools.enter.SchoolLink
import com.zoonk.schools.enter.SecondStepSheet
import com.zoonk.schools.navigation.rememberSchoolNavigator
import com.zoonk.schools.student.buddy.BuddySheet
import com.zoonk.schools.student.buddy.StudentFace
import com.zoonk.schools.student.study.StudentMenuItems
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.initialsOf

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
    // A card or a family's link opened over somebody's app, which it may end.
    var isEntering by rememberSaveable { mutableStateOf(false) }

    CompositionLocalProvider(
        LocalSnackbarHostState provides rememberWindowSnackbars(app.snackbars),
        LocalSnackbarLayer provides remember { SnackbarLayer() },
        LocalOpenWork provides remember { OpenWork() },
        LocalPrivatePictures provides remember(signedIn?.person?.session) { PrivatePictures(app.images, signedIn?.person?.session) },
    ) {
        Surface(Modifier.fillMaxSize()) {
            when {
                state == SchoolSessionState.Restoring -> {
                    PageLoading()
                }

                signedIn == null || isEntering || link != null -> {
                    // Gone once somebody is in: what a child tapped is never there for the next.
                    OnlyFor("enter") {
                        WayIn(app, link, onLinkOpened = {
                            isEntering = true
                            onLinkOpened()
                        }, onDone = { isEntering = false }, hasAppBehind = signedIn != null)
                    }
                }

                else -> {
                    PersonApp(app, signedIn)
                }
            }
        }
    }
}

@Composable
private fun WayIn(
    app: SchoolsContainer,
    link: SchoolLink?,
    onLinkOpened: () -> Unit,
    onDone: () -> Unit,
    hasAppBehind: Boolean,
) {
    val model = viewModel { EnterViewModel(app.waysIn, app.sessions, link, createSavedStateHandle()) }
    LaunchedEffect(link) {
        if (link != null) {
            model.open(link)
            onLinkOpened()
        }
    }
    LaunchedEffect(model.isIn) {
        if (model.isIn) {
            onDone()
            model.taken()
        }
    }
    EnterScreen(model, onLeave = if (hasAppBehind) onDone else null)
}

@Composable
private fun PersonApp(
    app: SchoolsContainer,
    signedIn: SchoolSessionState.SignedIn,
) {
    val asksSecondStep by app.secondStep.isAsked.collectAsStateWithLifecycle()
    val leaving = rememberLeaving(app, signedIn.person.session)
    OnlyFor(signedIn.person.session.localId) {
        val navigator = rememberSchoolNavigator()
        var isPickingBuddy by rememberSaveable { mutableStateOf(false) }
        val isStudent = signedIn.person.kind == WhoAmIOutput.Kind.STUDENT
        val bar =
            remember(app, signedIn, leaving, navigator) {
                TabRootBar(
                    title = { SchoolMenu(signedIn.here, onOpen = app.sessions::switchTo) },
                    actions = {
                        if (isStudent) {
                            AccountMenu(
                                signedIn.person,
                                onLogOut = leaving::sendThenLeave,
                                face = { size ->
                                    StudentFace(
                                        initialsOf(
                                            signedIn.person.who.name
                                                .orEmpty(),
                                        ),
                                        size,
                                    )
                                },
                            ) { close -> StudentMenuItems(navigator, close) { isPickingBuddy = true } }
                        } else {
                            AccountMenu(signedIn.person, onLogOut = leaving::sendThenLeave)
                        }
                    },
                )
            }
        val entries = remember(app, navigator) { schoolEntries(app, navigator) }
        CompositionLocalProvider(LocalTabRootBar provides bar, LocalPeopleHere provides signedIn.here) {
            SchoolShell(navigator, placesOf(signedIn.here), entries)
            WhichIsRight(app.attendance)
            if (isPickingBuddy) BuddySheet(app, onClose = { isPickingBuddy = false })
        }
    }
    SaysWhatWasRefused(app.waiting)
    if (leaving.unsent.isNotEmpty()) NotSentYet(leaving.unsent, onStay = leaving::stay, onLogOut = leaving::leave)
    if (asksSecondStep) OnlyFor("second-step") { SecondStepSheet(app.waysIn, app.secondStep, signedIn.person.session) }
}
