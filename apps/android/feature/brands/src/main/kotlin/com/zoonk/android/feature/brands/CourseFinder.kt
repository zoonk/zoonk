package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.BrandProfile
import java.util.UUID

@Stable
internal class CourseFinder(
    private val entries: List<PageEntry>,
    /** What the page shows with nothing asked: a course stands for the lessons in it. */
    val listed: List<PageEntry>,
    val topics: List<CourseTopic>,
    private val index: CourseIndex,
    val typed: TextFieldState,
    private val picked: () -> String?,
    private val onPick: (String?) -> Unit,
    /** Someone went to the field, which wants what every lesson says. */
    val onSearch: () -> Unit,
    /** Nothing more is coming to look in, so what isn't found isn't here. */
    val isRead: Boolean,
) {
    val isLong get() = listed.size >= COURSES_WITH_TOPICS || entries.size >= LESSONS_WITH_FINDER

    val words by derivedStateOf { typed.text.trim().toString() }

    /** Null for everything. */
    val topic: CourseTopic? get() = topics.find { it.id.toString() == picked() }

    /** What's about the words someone typed, or on the topic they opened; null while the page shows everything. */
    val found: List<FoundEntry>? by derivedStateOf {
        val open = topic
        when {
            words.isNotEmpty() -> index.find(words)
            open != null -> listed.filter { it.topicId == open.id }.map(::FoundEntry)
            else -> null
        }
    }

    fun pick(key: String?) {
        typed.clearText()
        onPick(key)
    }
}

/** [opensOn] is the last part of a topic's address, from the link that opened the page. */
@Composable
internal fun rememberCourseFinder(
    brand: BrandProfile,
    app: AppContainer,
    opensOn: String?,
): CourseFinder {
    val locale = currentLocale()
    val typed = rememberTextFieldState()
    var isSearching by rememberSaveable { mutableStateOf(false) }
    // Titles find what they can until these are here.
    val read = if (isSearching && brand.isClaimed) lessonWords(brand.slug, app) else null
    val words = read?.value.orEmpty()
    val isRead = !brand.isClaimed || (read != null && read != LoadState.Idle && read != LoadState.Loading)
    val entries = remember(brand, words) { companyEntries(brand.companyCourses, words) + brand.allCourses.map(PageEntry::Course) }
    val listed = remember(entries) { entries.filter { it !is PageEntry.Company || it.lesson == null } }
    val named = remember(listed, brand) { courseTopics(listed, brand.topics) }
    var picked by rememberSaveable(opensOn) { mutableStateOf(named.find { it.slug == opensOn }?.id?.toString()) }
    return remember(entries, named, locale, isRead) {
        CourseFinder(
            entries,
            listed,
            named,
            CourseIndex(entries, brand.topics, locale),
            typed,
            { picked },
            onPick = { picked = it },
            onSearch = { isSearching = true },
            isRead,
        )
    }
}

@Composable
private fun lessonWords(
    brandSlug: String,
    app: AppContainer,
): LoadState<Map<UUID, SaidInLesson>> {
    val words by app.brands.lessonWords[BrandInLanguage(brandSlug, currentLocale().language)].collectShown()
    return words
}

@Composable
internal fun CourseFinderBar(
    finder: CourseFinder,
    width: Dp,
) {
    val field: @Composable (Modifier) -> Unit = {
        val question = stringResource(R.string.brands_finder)
        SearchField(finder.typed, label = question, placeholder = question, it, onFocus = finder.onSearch)
    }

    if (width >= FIELD_BESIDE_TOPICS) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            field(Modifier.width(FIELD_WIDTH))
            if (finder.topics.isNotEmpty()) Topics(finder, Modifier.weight(1f).bleed(LIST_ITEM_INSET))
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            field(Modifier.fillMaxWidth())
            if (finder.topics.isNotEmpty()) Topics(finder, Modifier.bleed(LIST_ITEM_INSET))
        }
    }
}

/** Its chips start a list row's inset inside the row, which [modifier] takes back. */
@Composable
private fun Topics(
    finder: CourseFinder,
    modifier: Modifier,
) {
    val isSearching = finder.words.isNotEmpty()
    val open = finder.topic.takeUnless { isSearching }
    val all = FilterTab(null, stringResource(R.string.brands_topic_all), count = 0, selected = open == null && !isSearching)
    val tabs = finder.topics.map { FilterTab(it.id.toString(), it.name, count = 0, selected = it == open) }
    FilterChips(listOf(all) + tabs, stringResource(R.string.brands_topics), finder::pick, modifier)
}

private val FIELD_BESIDE_TOPICS = 840.dp
private val FIELD_WIDTH = 368.dp
