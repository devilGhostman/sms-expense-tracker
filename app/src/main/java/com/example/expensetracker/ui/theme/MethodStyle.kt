package com.example.expensetracker.ui.theme

import androidx.compose.ui.graphics.Color
import com.example.expensetracker.data.model.PaymentMethod

fun PaymentMethod.color(): Color = when (this) {
    PaymentMethod.UPI -> Color(0xFF10B981)
    PaymentMethod.DEBIT_CARD -> Color(0xFF6366F1)
    PaymentMethod.CREDIT_CARD -> Color(0xFFF59E0B)
    PaymentMethod.OTHER -> Color(0xFF94A3B8)
}
