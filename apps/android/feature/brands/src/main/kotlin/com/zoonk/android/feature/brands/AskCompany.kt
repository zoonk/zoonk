package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.BrandProfile
import kotlinx.coroutines.launch

/** Sends a company what someone wants from it, in their own words. Pressing the button is what agrees to it, and nothing says who. */
internal class AskCompanyViewModel(
    private val brandSlug: String,
    private val brands: BrandsStore,
) : ViewModel() {
    /** What was sent last, and whether it went through. */
    data class Said(
        val words: String,
        val isSent: Boolean,
    )

    val visit = Visit()

    private val said = visit.outcome<Said>()

    var isSending by mutableStateOf(false)
        private set

    /** What came of sending [words], until they change. */
    fun saidOf(words: String): Said? = said.value?.takeIf { it.words == words }

    fun send(
        words: String,
        language: String,
    ) {
        if (words.isEmpty() || isSending || saidOf(words)?.isSent == true) return
        isSending = true
        val visited = visit.number
        viewModelScope.launch {
            val isSent = brands.ask(brandSlug, words.take(MAX_WORDS), language)
            isSending = false
            said.send(visited, Said(words, isSent))
        }
    }

    companion object {
        const val MAX_WORDS = 300
    }
}

@Composable
internal fun rememberAskCompany(
    brandSlug: String,
    app: AppContainer,
): AskCompanyViewModel =
    viewModel(key = "ask-$brandSlug") { AskCompanyViewModel(brandSlug, app.brands) }
        .also { VisitOf(it.visit) }

/** The last thing on a company's page: what they still want, in their own words. */
@Composable
internal fun AskCompany(
    company: String,
    ask: AskCompanyViewModel,
) {
    val words = rememberTextFieldState()
    WantedForm(stringResource(R.string.brands_ask_title), placeholder = stringResource(R.string.brands_finder), words) {
        SendToCompany(company, words.trimmed, ask)
    }
}

/** On the page of a company nobody claimed, what someone wants opens Zoonk's own start with their words in it. */
@Composable
internal fun StartOnZoonk(navigator: AppNavigator) {
    val words = rememberTextFieldState()
    WantedForm(stringResource(R.string.brands_finder), placeholder = null, words) { StartPlanButton(words.trimmed, navigator) }
}

private val TextFieldState.trimmed get() = text.trim().toString()

@Composable
private fun WantedForm(
    title: String,
    placeholder: String?,
    words: TextFieldState,
    action: @Composable () -> Unit,
) = Column(Modifier.widthIn(max = BRAND_COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(12.dp)) {
    WholeWordsText(title, MaterialTheme.typography.titleLarge, Modifier.semantics { heading() })
    OutlinedTextField(
        state = words,
        modifier = Modifier.fillMaxWidth().semantics { contentDescription = title },
        placeholder = placeholder?.let { { Text(it) } },
        maxLength = AskCompanyViewModel.MAX_WORDS,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
        lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = 4),
    )
    action()
}

/** [words] are what a field on the page already has. It never says the company answers, since nobody keeps who asked. */
@Composable
internal fun SendToCompany(
    company: String,
    words: String,
    ask: AskCompanyViewModel,
) {
    val language = currentLocale().language
    val said = ask.saidOf(words)

    if (said?.isSent == true) {
        Row(
            Modifier.heightIn(min = 48.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            DoneMark()
            Text(stringResource(R.string.brands_ask_sent, company), style = MaterialTheme.typography.titleSmall)
        }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedButton(onClick = { ask.send(words, language) }, enabled = words.isNotEmpty(), busy = ask.isSending) {
            Text(stringResource(R.string.brands_ask_send, company))
        }
        if (said != null) InlineFailure(stringResource(R.string.brands_ask_failed))
    }
}

@Composable
internal fun StartPlanButton(
    words: String,
    navigator: AppNavigator,
) = OutlinedButton(onClick = { navigator.open(AppRoute.StartGoal(goal = words)) }, enabled = words.isNotEmpty()) {
    Text(stringResource(R.string.goal_box_submit))
}

/** Who what's typed on a brand's page goes to: the company that runs it, or Zoonk while nobody does. */
@Composable
internal fun WantedAction(
    brand: BrandProfile,
    words: String,
    ask: AskCompanyViewModel,
    navigator: AppNavigator,
) = if (brand.isClaimed) SendToCompany(brand.name, words, ask) else StartPlanButton(words, navigator)
