package com.zoonk.android.feature.goalcontent

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import com.zoonk.android.R
import java.net.URI

/** [text] with [words] opening [url]; plain when the words aren't in it. */
fun linked(
    text: String,
    words: String,
    url: String,
): AnnotatedString =
    buildAnnotatedString {
        append(text)
        val start = text.indexOf(words)
        if (start >= 0) addLink(LinkAnnotation.Url(url), start, start + words.length)
    }

/** A source's site as people say it: "inep.gov.br". */
fun sourceHost(url: String): String =
    runCatching { URI(url).host }
        .getOrNull()
        ?.removePrefix("www.")
        ?: url

/** Main's `QuestionsSourceText`: where an exam's questions per subject were counted, its site a link. */
@Composable
fun questionsSource(
    edition: String?,
    url: String,
): AnnotatedString {
    val publisher = sourceHost(url)
    val sentence =
        if (edition != null) {
            stringResource(R.string.goalcontent_questions_source_edition, edition, publisher)
        } else {
            stringResource(R.string.goalcontent_questions_source_latest, publisher)
        }

    return linked(sentence, publisher, url)
}
