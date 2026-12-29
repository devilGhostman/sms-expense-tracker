package com.example.expensetracker.data.local

import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import com.example.expensetracker.data.model.TransactionSource
import com.example.expensetracker.data.model.TransactionType
import java.math.BigDecimal
import kotlin.random.Random

fun ExpenseTransaction.toEntity(): TransactionEntity = TransactionEntity(
    id = when (source) {
        TransactionSource.SMS -> stableId(timestampMillis, body)
        TransactionSource.MANUAL -> Random.nextLong(Long.MIN_VALUE, Long.MAX_VALUE)
    },
    amount = amount.toPlainString(),
    body = body,
    timestampMillis = timestampMillis,
    method = method.name,
    type = type.name,
    source = source.name,
    note = note,
    title = title,
    summary = summary,
)

fun TransactionEntity.toDomain(): ExpenseTransaction = ExpenseTransaction(
    id = id,
    amount = BigDecimal(amount),
    body = body,
    timestampMillis = timestampMillis,
    method = runCatching { PaymentMethod.valueOf(method) }.getOrDefault(PaymentMethod.OTHER),
    type = runCatching { TransactionType.valueOf(type) }.getOrDefault(TransactionType.EXPENSE),
    source = runCatching { TransactionSource.valueOf(source) }.getOrDefault(TransactionSource.SMS),
    note = note,
    title = title,
    summary = summary,
)

private fun stableId(timestampMillis: Long, body: String): Long =
    31L * timestampMillis + body.hashCode()
