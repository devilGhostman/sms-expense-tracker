package com.example.expensetracker.ui.viewmodel

import android.app.Application
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.expensetracker.ExpenseApplication
import com.example.expensetracker.data.model.PaymentMethod
import com.example.expensetracker.data.model.TransactionType
import com.example.expensetracker.data.repository.SmsExpenseRepository
import com.example.expensetracker.domain.ExpenseSummarizer
import java.math.BigDecimal
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class ExpenseViewModel(
    private val repository: SmsExpenseRepository,
) : ViewModel() {

    private val selectedMonth = MutableStateFlow(YearMonth.now())
    private val permissionAndLoading = MutableStateFlow(PermissionState())

    private val summaryState: StateFlow<SummaryResult> =
        combine(
            repository.observeExpenses(),
            selectedMonth,
        ) { expenses, month ->
            val summary = ExpenseSummarizer.summarize(expenses, selectedMonth = month)
            SummaryResult(summary = summary, hasData = expenses.isNotEmpty())
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = SummaryResult(ExpenseSummarizer.summarize(emptyList(), YearMonth.now()), false),
        )

    val uiState: StateFlow<ExpenseUiState> =
        combine(summaryState, permissionAndLoading) { summary, perm ->
            ExpenseUiState(
                hasSmsPermission = perm.granted,
                isLoading = perm.loading,
                hasData = summary.hasData,
                summary = summary.summary,
                errorMessage = perm.errorMessage,
            )
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = ExpenseUiState(),
        )

    fun selectMonth(month: YearMonth) {
        selectedMonth.value = month
    }

    fun addTransaction(
        title: String,
        summary: String,
        amount: BigDecimal,
        timestampMillis: Long,
        method: PaymentMethod,
        type: TransactionType,
    ) {
        viewModelScope.launch {
            val result = repository.addManualTransaction(
                title = title,
                summary = summary,
                amount = amount,
                timestampMillis = timestampMillis,
                method = method,
                type = type,
            )
            if (result.isSuccess) {
                selectedMonth.value = YearMonth.from(
                    Instant.ofEpochMilli(timestampMillis).atZone(ZoneId.systemDefault()),
                )
            } else {
                permissionAndLoading.update { it.copy(errorMessage = ADD_FAILED_MESSAGE) }
            }
        }
    }

    fun deleteManualTransaction(id: Long) {
        viewModelScope.launch {
            val result = repository.deleteManualTransaction(id)
            if (result.isFailure) {
                permissionAndLoading.update { it.copy(errorMessage = DELETE_FAILED_MESSAGE) }
            }
        }
    }

    fun onPermissionChecked(granted: Boolean) {
        permissionAndLoading.update { it.copy(granted = granted) }
        if (granted) refresh()
    }

    fun onPermissionResult(granted: Boolean) {
        permissionAndLoading.update {
            it.copy(
                granted = granted,
                errorMessage = if (granted) null else PERMISSION_REQUIRED_MESSAGE,
            )
        }
        if (granted) refresh()
    }

    fun refresh() {
        if (!permissionAndLoading.value.granted) {
            permissionAndLoading.update { it.copy(errorMessage = PERMISSION_REQUIRED_MESSAGE) }
            return
        }
        permissionAndLoading.update { it.copy(loading = true, errorMessage = null) }
        viewModelScope.launch {
            val result = repository.refreshFromSms()
            permissionAndLoading.update {
                it.copy(
                    loading = false,
                    errorMessage = if (result.isFailure) READ_FAILED_MESSAGE else null,
                )
            }
        }
    }

    private data class PermissionState(
        val granted: Boolean = false,
        val loading: Boolean = false,
        val errorMessage: String? = null,
    )

    private data class SummaryResult(
        val summary: com.example.expensetracker.domain.model.ExpenseSummary,
        val hasData: Boolean,
    )

    companion object {
        private const val PERMISSION_REQUIRED_MESSAGE =
            "SMS permission is required to calculate expenses from messages."
        private const val READ_FAILED_MESSAGE =
            "Unable to read SMS. Grant SMS permission and try again."
        private const val ADD_FAILED_MESSAGE =
            "Unable to save the transaction. Please try again."
        private const val DELETE_FAILED_MESSAGE =
            "Unable to delete the transaction. Please try again."

        val Factory: ViewModelProvider.Factory = viewModelFactory {
            initializer {
                val app = this[APPLICATION_KEY] as Application
                ExpenseViewModel((app as ExpenseApplication).repository)
            }
        }
    }
}
