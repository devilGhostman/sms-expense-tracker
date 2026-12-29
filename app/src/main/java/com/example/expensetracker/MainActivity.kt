package com.example.expensetracker

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.expensetracker.ui.screens.ExpenseTrackerScreen
import com.example.expensetracker.ui.theme.ExpenseTrackerTheme
import com.example.expensetracker.ui.viewmodel.ExpenseViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            val viewModel: ExpenseViewModel = viewModel(factory = ExpenseViewModel.Factory)
            val state by viewModel.uiState.collectAsStateWithLifecycle()

            val permissionLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission(),
            ) { granted ->
                viewModel.onPermissionResult(granted)
            }

            LaunchedEffect(Unit) {
                val granted = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.READ_SMS,
                ) == PackageManager.PERMISSION_GRANTED
                viewModel.onPermissionChecked(granted)
            }

            ExpenseTrackerTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    ExpenseTrackerScreen(
                        state = state,
                        onRequestPermission = { permissionLauncher.launch(Manifest.permission.READ_SMS) },
                        onRefresh = { viewModel.refresh() },
                        onSelectMonth = { viewModel.selectMonth(it) },
                        onAddTransaction = {
                            viewModel.addTransaction(
                                title = it.title,
                                summary = it.summary,
                                amount = it.amount,
                                timestampMillis = it.timestampMillis,
                                method = it.method,
                                type = it.type,
                            )
                        },
                        onDeleteManualTransaction = { viewModel.deleteManualTransaction(it) },
                    )
                }
            }
        }
    }
}
