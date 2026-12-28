package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.feature.brands.BrandsStore
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.SharedCompany
import kotlinx.coroutines.launch
import java.util.UUID

/** Stopping a company from seeing the learner, which asks first since it also unfollows it. */
@OptIn(SavedStateHandleSaveableApi::class)
class SharedCompaniesViewModel(
    private val brands: BrandsStore,
    handle: SavedStateHandle,
) : ViewModel() {
    private var asked by handle.saveable(key = "stopsSharing") { mutableStateOf<String?>(null) }

    val visit = Visit(onEnd = { asked = null })

    /** A company still shares: the stop didn't save on this visit. */
    val failed = visit.outcome<Unit>()

    val asking: UUID? get() = asked?.let(UUID::fromString)

    var isStopping by mutableStateOf(false)
        private set

    fun ask(id: UUID) {
        asked = id.toString()
    }

    fun dismiss() {
        if (!isStopping) asked = null
    }

    fun stop() {
        val id = asking ?: return
        if (isStopping) return
        isStopping = true
        val started = visit.number
        viewModelScope.launch {
            val result = brands.stopSharing(id)
            isStopping = false
            if (started == visit.number) asked = null
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }
}

/** Main's "Companies" in Privacy: who sees the learner, each with the way to stop. Nothing shows without one. */
@Composable
internal fun SharedCompanies(app: AppContainer) {
    val shared by app.brands.sharing.collectShown()
    val stops = viewModel { SharedCompaniesViewModel(app.brands, createSavedStateHandle()) }
    VisitOf(stops.visit)
    ActOn(stops.failed) { app.snackbars.show(R.string.brands_save_failed) }
    val companies = shared.value ?: return

    SharedCompanyList(companies, stops::ask)
    companies.firstOrNull { it.id == stops.asking }?.let { StopSharing(it.name, stops.isStopping, stops::stop, stops::dismiss) }
}

@Composable
internal fun SharedCompanyList(
    companies: List<SharedCompany>,
    onStop: (UUID) -> Unit,
) = SettingsSection(stringResource(R.string.settings_companies)) {
    companies.forEach { company ->
        val spoken = stringResource(R.string.settings_stop_sharing_named, company.name)
        CompanyActionRow(company.mark) {
            OutlinedButton(
                onClick = { onStop(company.id) },
                modifier = Modifier.semantics { contentDescription = spoken },
                size = ButtonSize.Small,
            ) { Text(stringResource(R.string.settings_stop_sharing), Modifier.clearAndSetSemantics {}) }
        }
    }
}

/**
 * A company with the one thing to do about it ([action], a button) at its end. At large text the button goes under the
 * words, so a long name keeps its words whole.
 */
@Composable
private fun CompanyActionRow(
    company: BrandMark,
    action: @Composable () -> Unit,
) {
    val stacked = isLargeText()
    // A row's footer starts after a symbol, and a company's mark is wider.
    val wordsStart = companyMarkSize() - rowMarkSize()
    ListRow(
        headline = { Text(company.name) },
        leading = { CompanyMark(company) },
        leadingIsGlyph = false,
        footer = if (stacked) ({ Box(Modifier.padding(start = wordsStart)) { action() } }) else null,
        trailing = action.takeUnless { stacked },
        chevron = false,
    )
}

@Composable
internal fun StopSharing(
    company: String,
    busy: Boolean,
    onStop: () -> Unit,
    onDismiss: () -> Unit,
) = AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(stringResource(R.string.settings_stop_sharing_question, company)) },
    text = { Text(stringResource(R.string.settings_stop_sharing_description, company)) },
    confirmButton = { TextButton(onClick = onStop, busy = busy) { Text(stringResource(R.string.settings_stop_sharing)) } },
    dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text(stringResource(R.string.settings_cancel)) } },
)
