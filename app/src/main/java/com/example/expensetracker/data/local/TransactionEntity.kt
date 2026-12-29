package com.example.expensetracker.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "transactions")
data class TransactionEntity(
    // For SMS: stable hash of (timestamp + body) so re-scanning upserts instead of duplicating.
    // For manual entries: a unique random id assigned at insert time.
    @PrimaryKey val id: Long,
    val amount: String,
    val body: String,
    val timestampMillis: Long,
    val method: String,
    val type: String,
    val source: String,
    val note: String?,
    val title: String?,
    val summary: String?,
)
