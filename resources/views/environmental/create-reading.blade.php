<x-app-layout>
    @section('page-title', 'Add Reading')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Environmental Reading</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('environmental.reading.store') }}">
            @csrf
            <div class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Sensor ID *</label>
                        <input type="text" name="sensor_id" required class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., ESP32-001"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Location *</label>
                        <input type="text" name="location" required class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., Barn A"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Temperature (°C)</label>
                        <input type="number" step="0.01" name="temperature" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Humidity (%)</label>
                        <input type="number" step="0.01" name="humidity" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Water Level (cm)</label>
                        <input type="number" step="0.01" name="water_level" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Ammonia Level</label>
                        <input type="number" step="0.01" name="ammonia_level" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('environmental.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
