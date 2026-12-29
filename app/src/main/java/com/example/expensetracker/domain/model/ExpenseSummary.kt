package com.example.expensetracker.domain.model

import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth

data class MonthlySpend(
    val yearMonth: YearMonth,
    val total: BigDecimal,
    val transactionCount: Int,
)

data class MethodSpend(
    val method: PaymentMethod,
    val label: String = method.label,
    val total: BigDecimal,
    val transactionCount: Int,
)

/** Transactions on a single day within the selected month, with income/expense totals for that day. */
data class DaySpend(
    val date: LocalDate,
    val income: BigDecimal,
    val expense: BigDecimal,
    val transactions: List<ExpenseTransaction>,
) {
    val net: BigDecimal get() = income - expense
}

data class ExpenseSummary(
    // Expense-only totals used by the dashboard.
    val currentMonthTotal: BigDecimal,
    val currentYearTotal: BigDecimal,
    val overallTotal: BigDecimal,
    val monthlySpends: List<MonthlySpend>,
    // Details for the month the user is currently viewing.
    val selectedMonth: YearMonth,
    val selectedMonthTotal: BigDecimal,
    val selectedMonthMethodSpends: List<MethodSpend>,
    val selectedMonthTransactions: List<ExpenseTransaction>,
    // Income / expense / net for the selected month, and its day-wise breakdown.
    val selectedMonthIncome: BigDecimal,
    val selectedMonthExpense: BigDecimal,
    val selectedMonthDays: List<DaySpend>,
) {
    val selectedMonthNet: BigDecimal get() = selectedMonthIncome - selectedMonthExpense

    companion object {
        fun empty(selectedMonth: YearMonth): ExpenseSummary = ExpenseSummary(
            currentMonthTotal = BigDecimal.ZERO,
            currentYearTotal = BigDecimal.ZERO,
            overallTotal = BigDecimal.ZERO,
            monthlySpends = emptyList(),
            selectedMonth = selectedMonth,
            selectedMonthTotal = BigDecimal.ZERO,
            selectedMonthMethodSpends = emptyList(),
            selectedMonthTransactions = emptyList(),
            selectedMonthIncome = BigDecimal.ZERO,
            selectedMonthExpense = BigDecimal.ZERO,
            selectedMonthDays = emptyList(),
        )
    }
}
