<x-app-layout>
    @section('page-title', 'Farm Profitability')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Farm Profitability Dashboard</h2>
            <div class="flex gap-2">
                <a href="{{ route('financial.income.create') }}" class="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 text-sm">+ Income</a>
                <a href="{{ route('financial.expense.create') }}" class="bg-red-600 text-white px-3 py-2 rounded-lg hover:bg-red-700 text-sm">+ Expense</a>
            </div>
        </div>
    </x-slot>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Monthly Income</p>
            <p class="text-2xl font-bold text-green-600">{{ number_format($monthlyIncome, 2) }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Monthly Expenses</p>
            <p class="text-2xl font-bold text-red-600">{{ number_format($monthlyExpenses, 2) }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Monthly Profit</p>
            <p class="text-2xl font-bold {{ $monthlyProfit >= 0 ? 'text-green-600' : 'text-red-600' }}">{{ number_format($monthlyProfit, 2) }}</p>
        </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Annual Income</p>
            <p class="text-2xl font-bold text-green-600">{{ number_format($annualIncome, 2) }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Annual Expenses</p>
            <p class="text-2xl font-bold text-red-600">{{ number_format($annualExpenses, 2) }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <p class="text-sm text-gray-500">Annual Profit</p>
            <p class="text-2xl font-bold {{ $annualProfit >= 0 ? 'text-green-600' : 'text-red-600' }}">{{ number_format($annualProfit, 2) }}</p>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Monthly Profit Trend</h3>
            <canvas id="profitChart" height="250"></canvas>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Expense Breakdown</h3>
            <canvas id="expenseChart" height="250"></canvas>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Recent Income</h3>
            @forelse($recentIncome as $inc)
            <div class="flex justify-between py-2 border-b last:border-0">
                <div>
                    <p class="text-sm font-medium">{{ $inc->description }}</p>
                    <p class="text-xs text-gray-500">{{ ucfirst(str_replace('_',' ',$inc->category)) }} - {{ $inc->date->format('M d') }}</p>
                </div>
                <span class="text-green-600 font-medium">+{{ number_format($inc->amount, 2) }}</span>
            </div>
            @empty
            <p class="text-gray-500 text-sm">No income records.</p>
            @endforelse
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Recent Expenses</h3>
            @forelse($recentExpenses as $exp)
            <div class="flex justify-between py-2 border-b last:border-0">
                <div>
                    <p class="text-sm font-medium">{{ $exp->description }}</p>
                    <p class="text-xs text-gray-500">{{ ucfirst($exp->category) }} - {{ $exp->date->format('M d') }}</p>
                </div>
                <span class="text-red-600 font-medium">-{{ number_format($exp->amount, 2) }}</span>
            </div>
            @empty
            <p class="text-gray-500 text-sm">No expense records.</p>
            @endforelse
        </div>
    </div>

    @push('scripts')
    <script>
        new Chart(document.getElementById('profitChart').getContext('2d'), {
            type: 'bar',
            data: {
                labels: {!! json_encode(array_column($monthlyTrend, 'month')) !!},
                datasets: [
                    { label: 'Income', data: {!! json_encode(array_column($monthlyTrend, 'income')) !!}, backgroundColor: 'rgba(22,163,74,0.6)' },
                    { label: 'Expenses', data: {!! json_encode(array_column($monthlyTrend, 'expenses')) !!}, backgroundColor: 'rgba(239,68,68,0.6)' }
                ]
            },
            options: { responsive: true, scales: { y: { beginAtZero: true } } }
        });
        new Chart(document.getElementById('expenseChart').getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: {!! json_encode($expenseByCategory->keys()->map(fn($k) => ucfirst($k))) !!},
                datasets: [{ data: {!! json_encode($expenseByCategory->values()) !!}, backgroundColor: ['#ef4444','#f97316','#eab308','#22c55e','#3b82f6','#8b5cf6','#ec4899','#6b7280','#14b8a6'] }]
            }
        });
    </script>
    @endpush
</x-app-layout>
