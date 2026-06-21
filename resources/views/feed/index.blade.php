<x-app-layout>
    @section('page-title', 'Feed Management')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Feed Management</h2>
            <div class="flex gap-2">
                <a href="{{ route('feed.type.create') }}" class="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 text-sm">+ Feed Type</a>
                <a href="{{ route('feed.inventory.create') }}" class="bg-purple-600 text-white px-3 py-2 rounded-lg hover:bg-purple-700 text-sm">+ Inventory</a>
                <a href="{{ route('feed.record.create') }}" class="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 text-sm">+ Feed Record</a>
            </div>
        </div>
    </x-slot>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-green-600">{{ $feedTypes->count() }}</p>
            <p class="text-sm text-gray-500">Feed Types</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-blue-600">{{ number_format($monthlyUsage, 1) }} kg</p>
            <p class="text-sm text-gray-500">Monthly Usage</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-purple-600">{{ number_format($totalFeedCost, 2) }}</p>
            <p class="text-sm text-gray-500">Total Feed Cost</p>
        </div>
    </div>

    <!-- Feed Types -->
    <div class="bg-white rounded-lg shadow p-6 mb-6">
        <h3 class="text-lg font-semibold mb-4">Feed Types & Inventory</h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            @foreach($feedTypes as $type)
            <div class="border rounded-lg p-4">
                <h4 class="font-medium text-gray-800">{{ $type->name }}</h4>
                <p class="text-sm text-gray-500">{{ $type->cost_per_unit }}/{{ $type->unit }}</p>
                <p class="text-sm text-gray-500 mt-1">Stock: {{ $type->inventory->sum('quantity') }} {{ $type->unit }}</p>
            </div>
            @endforeach
        </div>
    </div>

    <!-- Recent Feed Records -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="p-4 flex justify-between items-center">
            <h3 class="text-lg font-semibold">Recent Feed Records</h3>
            <a href="{{ route('feed.analytics') }}" class="text-sm text-green-600 hover:text-green-800">Analytics &rarr;</a>
        </div>
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Feed</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal/Pen</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quantity</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fed By</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($feedRecords as $r)
                <tr>
                    <td class="px-6 py-4 text-sm">{{ $r->feed_date->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->feedType->name }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->animal ? $r->animal->tag_id : ($r->pen_group ?? '-') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->quantity_given }} {{ $r->feedType->unit }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->time_of_day ? ucfirst($r->time_of_day) : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->fedByUser ? $r->fedByUser->name : '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="6" class="px-6 py-8 text-center text-gray-500">No feed records yet.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $feedRecords->links() }}</div>
    </div>
</x-app-layout>
