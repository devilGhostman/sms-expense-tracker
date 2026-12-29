package com.example.expensetracker

import android.app.Application
import com.example.expensetracker.data.local.ExpenseDatabase
import com.example.expensetracker.data.repository.SmsExpenseRepository
import com.example.expensetracker.data.repository.SmsInboxSource

class ExpenseApplication : Application() {
    val repository: SmsExpenseRepository by lazy {
        val database = ExpenseDatabase.getInstance(this)
        SmsExpenseRepository(
            inboxSource = SmsInboxSource(contentResolver),
            dao = database.transactionDao(),
        )
    }
}
