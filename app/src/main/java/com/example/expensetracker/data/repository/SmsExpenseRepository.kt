package com.example.expensetracker.data.repository

import com.example.expensetracker.data.local.TransactionDao
import com.example.expensetracker.data.local.toDomain
import com.example.expensetracker.data.local.toEntity
import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import com.example.expensetracker.data.model.TransactionSource
import com.example.expensetracker.data.model.TransactionType
import java.math.BigDecimal
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext

class SmsExpenseRepository(
    private val inboxSource: SmsInboxSource,
    private val dao: TransactionDao,
) {
    /** All persisted transactions, newest first, updated automatically as the DB changes. */
    fun observeExpenses(): Flow<List<ExpenseTransaction>> =
        dao.observeAll().map { entities -> entities.map { it.toDomain() } }

    /** Re-scan the SMS inbox and upsert every parsed transaction into the database. */
    suspend fun refreshFromSms(): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            dao.deleteFailedOrDeclinedSms()
            val parsed = inboxSource.readExpenses()
            dao.upsertAll(parsed.map { it.toEntity() })
        }
    }

    /** Insert a user-created transaction on the chosen date. */
    suspend fun addManualTransaction(
        title: String,
        summary: String,
        amount: BigDecimal,
        timestampMillis: Long,
        method: PaymentMethod,
        type: TransactionType,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val transaction = ExpenseTransaction(
                amount = amount,
                body = summary,
                timestampMillis = timestampMillis,
                method = method,
                type = type,
                source = TransactionSource.MANUAL,
                title = title,
                summary = summary,
            )
            dao.insert(transaction.toEntity())
        }
    }

    /** Delete a user-created transaction without touching SMS-imported rows. */
    suspend fun deleteManualTransaction(id: Long): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching { dao.deleteManualById(id) }
    }
}
