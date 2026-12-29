package com.example.expensetracker.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Dao
interface TransactionDao {
    @Query(
        """
        SELECT * FROM transactions
        WHERE NOT (
            source = 'SMS' AND (
                LOWER(body) LIKE '%failed%' OR
                LOWER(body) LIKE '%declin%'
            )
        )
        ORDER BY timestampMillis DESC
        """,
    )
    fun observeAll(): Flow<List<TransactionEntity>>

    @Upsert
    suspend fun upsertAll(transactions: List<TransactionEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(transaction: TransactionEntity)

    @Query("DELETE FROM transactions WHERE id = :id AND source = 'MANUAL'")
    suspend fun deleteManualById(id: Long)

    @Query(
        """
        DELETE FROM transactions
        WHERE source = 'SMS' AND (
            LOWER(body) LIKE '%failed%' OR
            LOWER(body) LIKE '%declin%'
        )
        """,
    )
    suspend fun deleteFailedOrDeclinedSms()
}
