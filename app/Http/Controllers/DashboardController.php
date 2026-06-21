<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\BreedingRecord;
use App\Models\ExpenseRecord;
use App\Models\FarmTask;
use App\Models\HealthAlert;
use App\Models\IncomeRecord;
use App\Models\InventoryItem;
use App\Models\MortalityRecord;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index()
    {
        $totalAnimals = Animal::where('status', 'alive')->count();
        $totalByType = Animal::where('status', 'alive')
            ->selectRaw('type, count(*) as count')
            ->groupBy('type')
            ->pluck('count', 'type');

        $pendingTasks = FarmTask::where('status', 'pending')
            ->whereDate('due_date', '<=', now()->addDays(3))
            ->count();

        $activeAlerts = HealthAlert::where('is_dismissed', false)
            ->where('is_read', false)
            ->count();

        $upcomingVaccinations = \App\Models\Vaccination::where('next_due_date', '<=', now()->addDays(7))
            ->where('next_due_date', '>=', now())
            ->with('animal')
            ->limit(5)
            ->get();

        $upcomingDewormings = \App\Models\Deworming::where('next_due_date', '<=', now()->addDays(7))
            ->where('next_due_date', '>=', now())
            ->with('animal')
            ->limit(5)
            ->get();

        $pregnantAnimals = BreedingRecord::where('status', 'pregnant')
            ->with(['dam', 'sire'])
            ->limit(5)
            ->get();

        $monthlyIncome = IncomeRecord::whereMonth('date', now()->month)
            ->whereYear('date', now()->year)
            ->sum('amount');

        $monthlyExpense = ExpenseRecord::whereMonth('date', now()->month)
            ->whereYear('date', now()->year)
            ->sum('amount');

        $recentMortality = MortalityRecord::with('animal')
            ->orderBy('date_of_death', 'desc')
            ->limit(3)
            ->get();

        $lowStockItems = InventoryItem::whereColumn('quantity', '<=', 'minimum_stock')
            ->limit(5)
            ->get();

        $expiringItems = InventoryItem::where('expiration_date', '<=', now()->addDays(30))
            ->where('expiration_date', '>=', now())
            ->limit(5)
            ->get();

        $recentTasks = FarmTask::with('assignedUser')
            ->where('status', '!=', 'completed')
            ->orderBy('due_date')
            ->limit(5)
            ->get();

        return view('dashboard', compact(
            'totalAnimals', 'totalByType', 'pendingTasks', 'activeAlerts',
            'upcomingVaccinations', 'upcomingDewormings', 'pregnantAnimals',
            'monthlyIncome', 'monthlyExpense', 'recentMortality',
            'lowStockItems', 'expiringItems', 'recentTasks'
        ));
    }
}
