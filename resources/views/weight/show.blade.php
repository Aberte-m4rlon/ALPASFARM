<x-app-layout>
    @section('page-title', 'Weight Growth - ' . $animal->tag_id)
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Weight Growth - {{ $animal->tag_id }}</h2></x-slot>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <!-- Growth Chart -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Growth Chart</h3>
            @if($records->count() > 0)
                <canvas id="growthChart" height="250"></canvas>
            @else
                <p class="text-gray-500">No weight records yet.</p>
            @endif
        </div>

        <!-- AI Prediction -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">AI Growth Prediction</h3>
            @if($prediction)
                <div class="space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <div class="bg-green-50 rounded-lg p-3">
                            <p class="text-xs text-gray-500">Daily Gain</p>
                            <p class="text-xl font-bold text-green-600">{{ $prediction['daily_gain'] }} kg/day</p>
                        </div>
                        <div class="bg-blue-50 rounded-lg p-3">
                            <p class="text-xs text-gray-500">Monthly Gain</p>
                            <p class="text-xl font-bold text-blue-600">{{ $prediction['monthly_gain'] }} kg/month</p>
                        </div>
                    </div>

                    @if($prediction['is_underweight'])
                        <div class="bg-red-50 border border-red-200 rounded-lg p-3">
                            <p class="text-sm font-medium text-red-600">Warning: This animal is losing weight. Investigate possible health issues.</p>
                        </div>
                    @endif

                    @if(count($prediction['predictions']) > 0)
                        <h4 class="font-medium text-gray-700 mt-4">Predicted Market-Ready Dates</h4>
                        <div class="space-y-2">
                            @foreach($prediction['predictions'] as $pred)
                                <div class="flex justify-between items-center py-2 border-b">
                                    <span class="font-medium">{{ $pred['target_weight'] }} kg</span>
                                    <span class="text-sm text-gray-600">{{ $pred['days_needed'] }} days ({{ $pred['estimated_date'] }})</span>
                                </div>
                            @endforeach
                        </div>
                    @endif
                </div>
            @else
                <p class="text-gray-500 text-sm">Need at least 3 weight records for predictions.</p>
            @endif
        </div>
    </div>

    <!-- Weight Records Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="p-4 flex justify-between items-center">
            <h3 class="text-lg font-semibold">Weight Records</h3>
            <a href="{{ route('weight.create') }}" class="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700">+ Add</a>
        </div>
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Weight (kg)</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Change</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Notes</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @foreach($records as $i => $record)
                <tr>
                    <td class="px-6 py-4 text-sm">{{ $record->recorded_date->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm font-medium">{{ $record->weight }} kg</td>
                    <td class="px-6 py-4 text-sm">
                        @if($i > 0)
                            @php $diff = $record->weight - $records[$i-1]->weight; @endphp
                            <span class="{{ $diff >= 0 ? 'text-green-600' : 'text-red-600' }}">
                                {{ $diff >= 0 ? '+' : '' }}{{ number_format($diff, 2) }} kg
                            </span>
                        @else - @endif
                    </td>
                    <td class="px-6 py-4 text-sm text-gray-500">{{ $record->notes ?? '-' }}</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>

    @if($records->count() > 0)
    @push('scripts')
    <script>
        new Chart(document.getElementById('growthChart').getContext('2d'), {
            type: 'line',
            data: {
                labels: {!! json_encode($records->pluck('recorded_date')->map(fn($d) => $d->format('M d'))) !!},
                datasets: [{
                    label: 'Weight (kg)',
                    data: {!! json_encode($records->pluck('weight')) !!},
                    borderColor: '#16a34a',
                    backgroundColor: 'rgba(22,163,74,0.1)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: 5,
                    pointBackgroundColor: '#16a34a'
                }]
            },
            options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: false } } }
        });
    </script>
    @endpush
    @endif
</x-app-layout>
