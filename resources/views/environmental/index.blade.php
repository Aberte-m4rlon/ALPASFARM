<x-app-layout>
    @section('page-title', 'Environmental Monitoring')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Environmental Monitoring (IoT)</h2>
            <div class="flex gap-2">
                <a href="{{ route('environmental.reading.create') }}" class="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 text-sm">+ Reading</a>
                <a href="{{ route('environmental.thresholds') }}" class="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 text-sm">Thresholds</a>
            </div>
        </div>
    </x-slot>

    <!-- Active Alerts -->
    @if($activeAlerts->count() > 0)
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
        <h3 class="font-semibold text-red-700 mb-2">Active Environmental Alerts</h3>
        @foreach($activeAlerts as $alert)
        <div class="flex items-center justify-between py-2 border-b border-red-100 last:border-0">
            <div>
                <p class="text-sm font-medium text-red-600">{{ ucfirst($alert->type) }} {{ $alert->condition }}: {{ $alert->value }} (threshold: {{ $alert->threshold }})</p>
                <p class="text-xs text-red-400">{{ $alert->location }} - {{ $alert->created_at->diffForHumans() }}</p>
            </div>
            <form method="POST" action="{{ route('environmental.alerts.resolve', $alert) }}">@csrf
                <button type="submit" class="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700">Resolve</button>
            </form>
        </div>
        @endforeach
    </div>
    @endif

    <!-- Current Readings by Location -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        @php $latest = $recentReadings->first(); @endphp
        <div class="bg-white rounded-lg shadow p-6 text-center">
            <svg class="w-10 h-10 text-red-500 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
            <p class="text-sm text-gray-500">Temperature</p>
            <p class="text-3xl font-bold text-gray-800">{{ $latest ? ($latest->temperature ?? '--') . ' °C' : '--' }}</p>
            <p class="text-xs text-gray-400 mt-1">{{ $latest ? $latest->recorded_at->diffForHumans() : 'No data' }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6 text-center">
            <svg class="w-10 h-10 text-blue-500 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/>
            </svg>
            <p class="text-sm text-gray-500">Humidity</p>
            <p class="text-3xl font-bold text-gray-800">{{ $latest ? ($latest->humidity ?? '--') . ' %' : '--' }}</p>
            <p class="text-xs text-gray-400 mt-1">{{ $latest ? $latest->recorded_at->diffForHumans() : 'No data' }}</p>
        </div>
        <div class="bg-white rounded-lg shadow p-6 text-center">
            <svg class="w-10 h-10 text-cyan-500 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
            </svg>
            <p class="text-sm text-gray-500">Water Level</p>
            <p class="text-3xl font-bold text-gray-800">{{ $latest ? ($latest->water_level ?? '--') . ' cm' : '--' }}</p>
            <p class="text-xs text-gray-400 mt-1">{{ $latest ? $latest->recorded_at->diffForHumans() : 'No data' }}</p>
        </div>
    </div>

    <!-- Charts -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Temperature Trend</h3>
            <canvas id="tempChart" height="200"></canvas>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Humidity Trend</h3>
            <canvas id="humChart" height="200"></canvas>
        </div>
    </div>

    <!-- Recent Readings Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
        <h3 class="text-lg font-semibold p-4">Recent Readings</h3>
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Temp</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Humidity</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Water</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sensor</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($recentReadings->take(20) as $r)
                <tr>
                    <td class="px-6 py-4 text-sm">{{ $r->recorded_at->format('M d H:i') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->location }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->temperature ? $r->temperature . ' °C' : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->humidity ? $r->humidity . ' %' : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->water_level ? $r->water_level . ' cm' : '-' }}</td>
                    <td class="px-6 py-4 text-sm text-gray-500">{{ $r->sensor_id }}</td>
                </tr>
                @empty
                <tr><td colspan="6" class="px-6 py-8 text-center text-gray-500">No readings yet.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>

    <!-- ESP32 API Info -->
    <div class="bg-white rounded-lg shadow p-6">
        <h3 class="text-lg font-semibold mb-4">ESP32 Integration</h3>
        <p class="text-sm text-gray-600 mb-2">POST data from your ESP32 to:</p>
        <code class="block bg-gray-100 p-3 rounded text-sm mb-2">POST {{ url('/api/environmental/reading') }}</code>
        <pre class="bg-gray-100 p-3 rounded text-xs overflow-x-auto">{
    "sensor_id": "ESP32-001",
    "location": "Barn A",
    "temperature": 32.5,
    "humidity": 65.0,
    "water_level": 25.0
}</pre>
    </div>

    @push('scripts')
    <script>
        @php
            $chartData = $recentReadings->take(24)->reverse();
        @endphp
        new Chart(document.getElementById('tempChart').getContext('2d'), {
            type: 'line',
            data: {
                labels: {!! json_encode($chartData->pluck('recorded_at')->map(fn($d) => $d->format('H:i'))) !!},
                datasets: [{ label: 'Temp (°C)', data: {!! json_encode($chartData->pluck('temperature')) !!}, borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.1)', fill: true }]
            },
            options: { responsive: true, scales: { y: { beginAtZero: false } } }
        });
        new Chart(document.getElementById('humChart').getContext('2d'), {
            type: 'line',
            data: {
                labels: {!! json_encode($chartData->pluck('recorded_at')->map(fn($d) => $d->format('H:i'))) !!},
                datasets: [{ label: 'Humidity (%)', data: {!! json_encode($chartData->pluck('humidity')) !!}, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true }]
            },
            options: { responsive: true, scales: { y: { beginAtZero: false } } }
        });
    </script>
    @endpush
</x-app-layout>
