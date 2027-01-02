package com.zoonk.schools.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeAlarmsOutput
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.data.PersonHere
import com.zoonk.schools.ui.InBrowserIcon
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun rememberAlarms(
    app: SchoolsContainer,
    person: PersonHere,
): Map<String, SeeAlarmsOutput> {
    if (person.kind != WhoAmIOutput.Kind.ADULT) return emptyMap()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val schools = person.who.schools.map { it.id }
    val open = remember(person.session.localId, schools) { mutableStateMapOf<String, SeeAlarmsOutput>() }
    LaunchedEffect(lifecycle, open, person.session.localId, schools) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            for (id in schools) {
                launch {
                    while (true) {
                        when (val result = app.classes.alarms(id)) {
                            is MutationResult.Done -> {
                                if (result.value.alarms.isEmpty()) open.remove(id) else open[id] = result.value
                            }

                            is MutationResult.Failed -> {}

                            MutationResult.Obsolete -> {
                                return@launch
                            }
                        }
                        delay(15_000)
                    }
                }
            }
        }
    }
    return open
}

@Suppress("MainActionInPage") // The alarm's own way to the child, over whatever page is open.
@Composable
internal fun AlarmBars(open: Map<String, SeeAlarmsOutput>) {
    if (open.isEmpty()) return
    val web = rememberOpenSchoolPage()
    // Ink on amber in both modes, as every count of who needs somebody.
    Surface(color = MaterialTheme.zoonk.warning, contentColor = Color.Black) {
        Column(
            Modifier
                .navigationBarsPadding()
                .imePadding()
                .heightIn(max = 160.dp)
                .verticalScroll(rememberScrollState())
                .semantics { liveRegion = LiveRegionMode.Assertive },
        ) {
            for ((schoolId, answer) in open) {
                val children = answer.alarms
                val names = children.map { child -> child.className?.let { "${child.name} ($it)" } ?: child.name }
                val path = children.singleOrNull()?.let { "absences/${it.absenceId}" } ?: "absences"
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    for (child in children.take(3)) {
                        PersonFace(child.personId, initialsOf(child.name), size = 32.dp)
                    }
                    Text(
                        pluralStringResource(R.plurals.school_alarm_where, names.size, formatList(names, currentLocale())),
                        Modifier.weight(1f),
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Button({ web("$path?school=$schoolId") }, trailingIcon = { InBrowserIcon() }) {
                        Text(stringResource(R.string.school_alarm_find))
                    }
                }
            }
        }
    }
}
