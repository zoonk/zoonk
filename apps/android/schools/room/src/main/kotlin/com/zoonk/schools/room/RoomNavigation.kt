package com.zoonk.schools.room

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.RoomPlace
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import kotlinx.coroutines.launch

fun EntryProviderScope<NavKey>.roomEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    entry<RoomPage> { page ->
        val store = app.room
        val close: () -> Unit = { navigator.back() }
        var skillId by rememberSaveable { mutableStateOf<String?>(null) }
        var subjectId by rememberSaveable { mutableStateOf(page.classSubjectId) }
        val place = remember(page, subjectId, skillId) { RoomPlace(page.classId, subjectId, skillId, page.testId) }
        // What this phone kept is on the screen before the school answers.
        LaunchedEffect(place) { store.restore(place) }
        val kept by store.run.collectAsState()
        val run = remember(kept, place) { store.findOpen(place.copy(skillId = null)) }

        if (run != null) {
            if (run.isOver) RoomEnd(run, store, onClose = close) else RoomPlay(run, store, onClose = close)
        } else {
            key(place) {
                val room = remember { store.room(place) }
                val state by room.collectShown()
                val scope = rememberCoroutineScope()
                ResourceScaffold(state, close, onRetry = { scope.launch { room.refresh() } }, onGoHome = close) { shown ->
                    RoomStart(
                        shown,
                        onSubject = {
                            subjectId = it
                            skillId = null
                        },
                        onSkill = { skillId = it },
                        onStart = { usesCards, teams -> store.start(shown, usesCards, teams) },
                        onClose = close,
                    )
                }
            }
        }
    }
}
