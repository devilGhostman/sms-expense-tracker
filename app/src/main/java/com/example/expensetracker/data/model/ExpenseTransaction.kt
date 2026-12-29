package com.example.expensetracker.data.model

import java.math.BigDecimal

data class ExpenseTransaction(
    val id: Long = 0L,
    val amount: BigDecimal,
    val body: String,
    val timestampMillis: Long,
    val method: PaymentMethod,
    val type: TransactionType = TransactionType.EXPENSE,
    val source: TransactionSource = TransactionSource.SMS,
    val note: String? = null,
    // User-editable label describing the transaction kind (e.g. UPI, Credit, Debit).
    val title: String? = null,
    // User-editable short description; defaults to the SMS text.
    val summary: String? = null,
) {
    /** Text shown as the transaction's primary label in lists. */
    val displayTitle: String
        get() = title?.takeIf { it.isNotBlank() }
            ?: note?.takeIf { it.isNotBlank() }
            ?: method.label

    /** Short description shown under the title; falls back to the raw SMS body. */
    val displaySummary: String
        get() = summary?.takeIf { it.isNotBlank() } ?: body
}
