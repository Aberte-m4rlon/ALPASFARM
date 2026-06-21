<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\ExpenseRecord;
use App\Models\IncomeRecord;
use Illuminate\Http\Request;

class FinancialController extends Controller
{
    public function index()
    {
        $currentMonth = now()->month;
        $currentYear = now()->year;

        $monthlyIncome = IncomeRecord::whereMonth('date', $currentMonth)
            ->whereYear('date', $currentYear)
            ->sum('amount');

        $monthlyExpenses = ExpenseRecord::whereMonth('date', $currentMonth)
            ->whereYear('date', $currentYear)
            ->sum('amount');

        $monthlyProfit = $monthlyIncome - $monthlyExpenses;

        $annualIncome = IncomeRecord::whereYear('date', $currentYear)->sum('amount');
        $annualExpenses = ExpenseRecord::whereYear('date', $currentYear)->sum('amount');
        $annualProfit = $annualIncome - $annualExpenses;

        $incomeByCategory = IncomeRecord::whereYear('date', $currentYear)
            ->selectRaw('category, SUM(amount) as total')
            ->groupBy('category')
            ->pluck('total', 'category');

        $expenseByCategory = ExpenseRecord::whereYear('date', $currentYear)
            ->selectRaw('category, SUM(amount) as total')
            ->groupBy('category')
            ->pluck('total', 'category');

        $monthlyTrend = [];
        for ($m = 1; $m <= 12; $m++) {
            $inc = IncomeRecord::whereMonth('date', $m)->whereYear('date', $currentYear)->sum('amount');
            $exp = ExpenseRecord::whereMonth('date', $m)->whereYear('date', $currentYear)->sum('amount');
            $monthlyTrend[] = [
                'month' => date('M', mktime(0, 0, 0, $m, 1)),
                'income' => $inc,
                'expenses' => $exp,
                'profit' => $inc - $exp,
            ];
        }

        $recentIncome = IncomeRecord::with('animal')
            ->orderBy('date', 'desc')
            ->limit(10)
            ->get();

        $recentExpenses = ExpenseRecord::with('animal')
            ->orderBy('date', 'desc')
            ->limit(10)
            ->get();

        return view('financial.index', compact(
            'monthlyIncome', 'monthlyExpenses', 'monthlyProfit',
            'annualIncome', 'annualExpenses', 'annualProfit',
            'incomeByCategory', 'expenseByCategory', 'monthlyTrend',
            'recentIncome', 'recentExpenses'
        ));
    }

    public function createIncome()
    {
        $animals = Animal::orderBy('tag_id')->get();
        return view('financial.create-income', compact('animals'));
    }

    public function storeIncome(Request $request)
    {
        $validated = $request->validate([
            'category' => 'required|in:animal_sale,milk_sale,breeding_fee,product_sale,other',
            'description' => 'required|string|max:255',
            'amount' => 'required|numeric|min:0.01',
            'date' => 'required|date',
            'animal_id' => 'nullable|exists:animals,id',
            'buyer_name' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        IncomeRecord::create($validated);

        return redirect()->route('financial.index')
            ->with('success', 'Income record added successfully.');
    }

    public function createExpense()
    {
        $animals = Animal::orderBy('tag_id')->get();
        return view('financial.create-expense', compact('animals'));
    }

    public function storeExpense(Request $request)
    {
        $validated = $request->validate([
            'category' => 'required|in:feed,medicine,veterinary,equipment,labor,maintenance,utilities,transport,other',
            'description' => 'required|string|max:255',
            'amount' => 'required|numeric|min:0.01',
            'date' => 'required|date',
            'animal_id' => 'nullable|exists:animals,id',
            'vendor_name' => 'nullable|string|max:255',
            'receipt_number' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        ExpenseRecord::create($validated);

        return redirect()->route('financial.index')
            ->with('success', 'Expense record added successfully.');
    }
}
