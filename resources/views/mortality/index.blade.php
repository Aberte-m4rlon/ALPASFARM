<x-app-layout>
    @section('page-title', 'Mortality & Risk Analysis')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Mortality & Risk Analysis</h2>
            <a href="{{ route('mortality.create') }}" class="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700">+ Record Death</a>
        </div>
    </x-slot>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-red-600">{{ $totalDeaths }}</p>
            <p class="text-sm text-gray-500">Total Deaths</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-orange-600">{{ $mortalityRate }}%</p>
            <p class="text-sm text-gray-500">Mortality Rate</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-gray-800">{{ $causeBreakdown->count() }}</p>
            <p class="text-sm text-gray-500">Cause Categories</p>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Cause Breakdown</h3>
            <canvas id="causeChart" height="200"></canvas>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Monthly Trend</h3>
            <canvas id="trendChart" height="200"></canvas>
        </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cause</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Age at Death</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($records as $r)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $r->animal) }}" class="text-green-600 hover:underline">{{ $r->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $r->date_of_death->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->cause_of_death }}</td>
                    <td class="px-6 py-4 text-sm"><span class="px-2 py-1 rounded-full text-xs bg-red-100 text-red-600">{{ ucfirst(str_replace('_',' ',$r->category)) }}</span></td>
                    <td class="px-6 py-4 text-sm">{{ $r->age_at_death ?? '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="5" class="px-6 py-8 text-center text-gray-500">No mortality records.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $records->links() }}</div>
    </div>

    @push('scripts')
    <script>
        new Chart(document.getElementById('causeChart').getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: {!! json_encode($causeBreakdown->keys()->map(fn($k) => ucfirst(str_replace('_',' ',$k)))) !!},
                datasets: [{
                    data: {!! json_encode($causeBreakdown->values()) !!},
                    backgroundColor: ['#ef4444','#f97316','#eab308','#22c55e','#3b82f6','#8b5cf6','#6b7280']
                }]
            }
        });
        new Chart(document.getElementById('trendChart').getContext('2d'), {
            type: 'line',
            data: {
                labels: {!! json_encode($monthlyTrend->map(fn($d) => date('M',mktime(0,0,0,$d->month,1)).' '.$d->year)) !!},
                datasets: [{
                    label: 'Deaths',
                    data: {!! json_encode($monthlyTrend->pluck('count')) !!},
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239,68,68,0.1)',
                    fill: true
                }]
            },
            options: { responsive: true, scales: { y: { beginAtZero: true } } }
        });
    </script>
    @endpush
</x-app-layout>
