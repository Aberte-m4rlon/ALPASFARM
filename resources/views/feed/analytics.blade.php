<x-app-layout>
    @section('page-title', 'Feed Analytics')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Feed Consumption Analytics</h2></x-slot>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Monthly Feed Usage</h3>
            <canvas id="usageChart" height="250"></canvas>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Feed Cost Breakdown</h3>
            @foreach($feedEfficiency as $fe)
            <div class="flex justify-between items-center py-2 border-b last:border-0">
                <span class="font-medium">{{ $fe['name'] }}</span>
                <div class="text-right">
                    <p class="text-sm">{{ number_format($fe['total_fed'], 1) }} kg used</p>
                    <p class="text-sm text-gray-500">Cost: {{ number_format($fe['cost'], 2) }}</p>
                </div>
            </div>
            @endforeach
        </div>
    </div>
    @push('scripts')
    <script>
        new Chart(document.getElementById('usageChart').getContext('2d'), {
            type: 'bar',
            data: {
                labels: {!! json_encode($monthlyData->map(fn($d) => date('M', mktime(0,0,0,$d->month,1)) . ' ' . $d->year)) !!},
                datasets: [{
                    label: 'Feed Used (kg)',
                    data: {!! json_encode($monthlyData->pluck('total_quantity')) !!},
                    backgroundColor: 'rgba(22,163,74,0.6)',
                    borderColor: '#16a34a',
                    borderWidth: 1
                }]
            },
            options: { responsive: true, scales: { y: { beginAtZero: true } } }
        });
    </script>
    @endpush
</x-app-layout>
