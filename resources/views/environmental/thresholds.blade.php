<x-app-layout>
    @section('page-title', 'Thresholds')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Environmental Thresholds</h2></x-slot>

    <div class="bg-white rounded-lg shadow p-6 max-w-2xl mb-6">
        <h3 class="text-lg font-semibold mb-4">Add/Update Threshold</h3>
        <form method="POST" action="{{ route('environmental.thresholds.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Location *</label>
                    <input type="text" name="location" required class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., Barn A"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Temp Min (°C) *</label>
                        <input type="number" step="0.01" name="temp_min" value="15" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Temp Max (°C) *</label>
                        <input type="number" step="0.01" name="temp_max" value="35" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Humidity Min (%) *</label>
                        <input type="number" step="0.01" name="humidity_min" value="30" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Humidity Max (%) *</label>
                        <input type="number" step="0.01" name="humidity_max" value="80" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Water Level Min (cm) *</label>
                    <input type="number" step="0.01" name="water_level_min" value="10" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
            </div>
            <div class="mt-4">
                <button type="submit" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">Save Threshold</button>
            </div>
        </form>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Temp Min</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Temp Max</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Hum Min</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Hum Max</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Water Min</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($thresholds as $t)
                <tr>
                    <td class="px-6 py-4 text-sm font-medium">{{ $t->location }}</td>
                    <td class="px-6 py-4 text-sm">{{ $t->temp_min }} °C</td>
                    <td class="px-6 py-4 text-sm">{{ $t->temp_max }} °C</td>
                    <td class="px-6 py-4 text-sm">{{ $t->humidity_min }} %</td>
                    <td class="px-6 py-4 text-sm">{{ $t->humidity_max }} %</td>
                    <td class="px-6 py-4 text-sm">{{ $t->water_level_min }} cm</td>
                </tr>
                @empty
                <tr><td colspan="6" class="px-6 py-8 text-center text-gray-500">No thresholds set.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</x-app-layout>
