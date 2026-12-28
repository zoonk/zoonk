package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.people.PeopleList
import com.zoonk.android.feature.people.PeopleListPage
import com.zoonk.android.feature.people.PersonRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadMoreFooter
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.api.models.PersonSummary
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.milliseconds

/** The people of a company or a product as its page shows them: a page of them, the rest as the list's end shows, and a search. */
internal class ShownPeople(
    val state: LoadState<PeopleListPage>,
    /** Null where the list has no search: a few are seen at a glance. */
    val query: TextFieldState?,
    /** What the words typed find; null until there are words and they're answered. */
    val found: List<PersonSummary>?,
    val rest: RestOfList?,
    val retry: () -> Unit,
)

/** Read once the tab is open ([isShown]), and kept as the reader goes between tabs. */
@Composable
internal fun rememberPeople(
    list: PeopleList,
    isShown: Boolean,
    app: AppContainer,
): ShownPeople? {
    val query = rememberTextFieldState()
    val scope = rememberCoroutineScope()
    if (!isShown) return null

    val resource = app.people.list[list]
    val state by resource.collectShown()
    val words = query.text.trim().toString()
    var searched by remember { mutableStateOf("") }
    LaunchedEffect(words) {
        if (words.isNotEmpty()) delay(PEOPLE_TYPING_PAUSE)
        searched = words
    }
    val found =
        if (words.isNotEmpty() && list is PeopleList.Company && searched.isNotEmpty()) {
            app.people.list[list.copy(words = searched)].collectShown().value
        } else {
            LoadState.Idle
        }
    var isLoading by remember(list) { mutableStateOf(false) }
    var failed by remember(list) { mutableStateOf(false) }
    val cursor = state.value?.nextCursor

    return ShownPeople(
        state = state,
        query = query.takeIf { list is PeopleList.Company && (state.value?.people?.size ?: 0) >= SEARCHED_FROM },
        found =
            when (found) {
                is LoadState.Loaded -> found.value.people
                LoadState.Empty -> emptyList()
                else -> null
            },
        rest =
            cursor?.let {
                RestOfList(it, isLoading, failed) {
                    if (!isLoading) {
                        isLoading = true
                        failed = false
                        scope.launch {
                            failed = !app.people.more(list)
                            isLoading = false
                        }
                    }
                }
            },
        retry = { scope.launch { resource.refresh() } },
    )
}

/** Somebody for each place of the grid, or [nobody] yet. */
internal fun LazyGridScope.people(
    people: ShownPeople?,
    across: Int,
    onOpen: (PersonSummary) -> Unit,
    nobody: @Composable () -> Unit,
) {
    when (val state = people?.state) {
        null, LoadState.Idle, LoadState.Loading -> {
            wide(key = "people-loading") {
                Box(Modifier.fillMaxWidth().padding(top = 48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }

        is LoadState.Failed -> {
            wide(key = "people-failed") { LoadFailedMessage(onRetry = people.retry, inBar = false) }
        }

        LoadState.Empty -> {
            empty(nobody)
        }

        is LoadState.Loaded -> {
            people.query?.let { query -> wide(key = "people-search") { SearchPeople(query) } }
            if (people.found?.isEmpty() == true) {
                wide(key = "people-none") {
                    Text(
                        stringResource(R.string.people_search_none),
                        Modifier.padding(top = 20.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                return
            }
            items(people.found ?: state.value.people, key = { "person-${it.username}" }, contentType = { "person" }) { person ->
                Box(Modifier.padding(top = 12.dp)) { PersonRow(person, isAmongOthers = across > 1) { onOpen(person) } }
            }
            people.rest?.takeIf { people.found == null }?.let { rest ->
                wide(key = "people-rest") {
                    LaunchedEffect(rest.cursor) { if (!rest.isLoading && !rest.failed) rest.load() }
                    LoadMoreFooter(
                        isLoading = rest.isLoading,
                        failed = rest.failed,
                        loadingLabel = stringResource(R.string.brands_loading_more),
                        failedText = stringResource(R.string.people_load_failed),
                        onRetry = rest.load,
                    )
                }
            }
        }
    }
}

@Composable
private fun SearchPeople(query: TextFieldState) {
    val label = stringResource(R.string.people_search)
    OutlinedTextField(
        state = query,
        modifier =
            Modifier
                .padding(top = 20.dp)
                .widthIn(max = PEOPLE_SEARCH_WIDTH)
                .fillMaxWidth()
                .semantics { contentDescription = label },
        placeholder = { Text(label) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        lineLimits = TextFieldLineLimits.SingleLine,
    )
}

/** Main's grid: people take the room brands do. */
internal fun peopleColumns(width: Dp): Int = brandColumns(width)

/** Fewer than this are seen at a glance. */
private const val SEARCHED_FROM = 9
private val PEOPLE_SEARCH_WIDTH = 384.dp
private val PEOPLE_TYPING_PAUSE = 250.milliseconds
