<x-app-layout>
    @section('page-title', 'Weight & Growth')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Weight & Growth Tracking</h2>
            <a href="{{ route('weight.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Weight Record</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Current Weight</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Records</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Recorded</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($animals as $animal)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $animal) }}" class="text-green-600 hover:underline">{{ $animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ ucfirst($animal->type) }}</td>
                    <td class="px-6 py-4 text-sm font-medium">{{ $animal->current_weight ? $animal->current_weight . ' kg' : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $animal->weight_records_count }}</td>
                    <td class="px-6 py-4 text-sm">{{ $animal->weightRecords->first() ? $animal->weightRecords->first()->recorded_date->format('M d, Y') : '-' }}</td>
                    <td class="px-6 py-4 text-sm">
                        <a href="{{ route('weight.show', $animal) }}" class="text-green-600 hover:text-green-800">View Growth &rarr;</a>
                    </td>
                </tr>
                @empty
                <tr><td colspan="6" class="px-6 py-8 text-center text-gray-500">No animals found.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $animals->links() }}</div>
    </div>
</x-app-layout>
