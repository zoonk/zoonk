package com.zoonk.android.feature.catalog

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamPage
import com.zoonk.api.models.ExamPageChoice
import com.zoonk.api.models.ExamPagePart
import com.zoonk.api.models.ExamPageSubject
import kotlinx.datetime.toJavaLocalDate

/** Main's `ExamFacts`: when the exam is and who runs it, each only when the official notice says so. */
@Composable
internal fun ExamFacts(exam: ExamPage) {
    val locale = currentLocale()

    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        exam.examDate?.let {
            val date = formatDate(it.toJavaLocalDate(), locale, DateStyle.Short)
            ExamFact(
                R.drawable.ic_calendar_month,
                stringResource(R.string.catalog_exam_date),
                if (exam.examDateExpected) stringResource(R.string.catalog_exam_date_expected, date) else date,
            )
        }
        exam.board?.let { ExamFact(R.drawable.ic_account_balance, stringResource(R.string.catalog_exam_board), it) }
    }
}

@Composable
private fun ExamFact(
    @DrawableRes icon: Int,
    label: String,
    value: String,
) {
    LineWithIcon(
        icon,
        value,
        Modifier.clearAndSetSemantics { contentDescription = "$label $value" },
        color = MaterialTheme.colorScheme.onSurface,
        style = MaterialTheme.typography.titleSmall,
    )
}

/** Main's `ExamSyllabus`: what's on the exam, as its official notice splits it. */
@Composable
internal fun ExamSyllabus(
    exam: ExamPage,
    lead: String?,
    disclosures: Disclosures,
) {
    val context = LocalContext.current

    Column(Modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                SectionTitle(stringResource(R.string.exam_map_title), Modifier.padding(end = 12.dp))
                exam.noticeUrl?.let { url ->
                    // Not a button, whose least width would hold a short word such as “Edital” off the column's edge.
                    LinkLabel(
                        stringResource(R.string.catalog_exam_guide),
                        Modifier.clickable(role = Role.Button) { openWebPage(context, url) },
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            }

            lead?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
        }

        exam.parts.forEachIndexed { index, part -> SyllabusPart(part, "exam:$index", disclosures) }
    }
}

@Composable
private fun SyllabusPart(
    part: ExamPagePart,
    key: String,
    disclosures: Disclosures,
) {
    val questions = part.questions?.let { questionCount(it) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val name = part.name
        if (name != null) {
            SectionHeader(name, detail = questions)
        } else if (questions != null) {
            Text(
                questions,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }

        if (part.subjects.isNotEmpty()) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) { SubjectRows(part.subjects, key, disclosures) }
        }

        part.choices.forEachIndexed { index, choice -> ChoiceCard(choice, part.questions, "$key:choice:$index", disclosures) }
    }
}

/** What candidates pick between: a card of its own, so nobody reads every option as theirs. */
@Composable
private fun ChoiceCard(
    choice: ExamPageChoice,
    partQuestions: Long?,
    key: String,
    disclosures: Disclosures,
) {
    // An option's count shows only where it isn't the whole part's, which the part already says.
    val options = choice.options.map { if (it.questions == partQuestions) it.copy(questions = null) else it }
    val showAll = disclosures.isOpen(key, byDefault = options.size <= LONG_CHOICE)

    OutlinedCard(Modifier.fillMaxWidth()) {
        SectionHeader(
            choice.name,
            Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, top = 16.dp, bottom = 12.dp),
            detail = choiceCount(choice),
        )
        ListDivider()
        SubjectRows(if (showAll) options else options.take(FIRST_OPTIONS), key, disclosures)

        if (!showAll) {
            val more = options.size - FIRST_OPTIONS
            OutlinedButton(
                onClick = { disclosures.toggle(key, byDefault = false) },
                modifier = Modifier.padding(start = LIST_ITEM_INSET, top = 4.dp, bottom = 12.dp),
                size = ButtonSize.Small,
            ) {
                Text(pluralStringResource(R.plurals.catalog_exam_show_more, more, more))
            }
        }
    }
}

/** How many of the options a candidate takes; null when no one number is right for all of them. */
@Composable
private fun choiceCount(choice: ExamPageChoice): String? =
    choice.take?.let { take ->
        stringResource(if (choice.fewest < take) R.string.catalog_exam_pick_up_to else R.string.catalog_exam_pick, take)
    }

/** The exam's subjects, each opening in place to what the notice says it covers. */
@Composable
private fun SubjectRows(
    subjects: List<ExamPageSubject>,
    key: String,
    disclosures: Disclosures,
) {
    val someOpen = subjects.any { it.topics.isNotEmpty() }

    subjects.forEachIndexed { index, subject ->
        val subjectKey = "$key:$index"
        val opens = subject.topics.isNotEmpty()
        val expanded = opens && disclosures.isOpen(subjectKey, byDefault = false)

        if (index > 0) ListDivider()
        ListRow(
            headline = { Text(subject.name) },
            supporting =
                if (subject.onlyFor.isEmpty()) {
                    null
                } else {
                    {
                        Text(
                            stringResource(R.string.catalog_exam_only_for, subject.onlyFor.joinToString(", ")),
                            // An exam can name every job a subject is for: one line until the subject opens.
                            maxLines = if (opens && !expanded) 1 else Int.MAX_VALUE,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                },
            meta = subject.questions?.let { { Text(questionCount(it)) } },
            onClick = if (opens) ({ disclosures.toggle(subjectKey, byDefault = false) }) else null,
            expanded = expanded.takeIf { opens },
            chevronSpace = someOpen,
        )
        if (expanded) Topics(subject.topics)
    }
}

@Composable
private fun Topics(topics: List<String>) {
    Column(
        Modifier.fillMaxWidth().padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET + 28.dp, bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        topics.forEach { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
    }
}

@Composable
private fun questionCount(count: Long): String = pluralStringResource(R.plurals.exam_questions, count.toInt(), count.toInt())

/** A choice longer than this shows its first options and folds the rest behind a button. */
private const val LONG_CHOICE = 8
private const val FIRST_OPTIONS = 5
