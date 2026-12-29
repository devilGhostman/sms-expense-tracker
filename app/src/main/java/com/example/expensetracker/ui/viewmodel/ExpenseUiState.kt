package com.example.expensetracker.ui.viewmodel

import com.example.expensetracker.domain.model.ExpenseSummary
import java.time.YearMonth

data class ExpenseUiState(
    val hasSmsPermission: Boolean = false,
    val isLoading: Boolean = false,
    val hasData: Boolean = false,
    val summary: ExpenseSummary = ExpenseSummary.empty(YearMonth.now()),
    val errorMessage: String? = null,
)
