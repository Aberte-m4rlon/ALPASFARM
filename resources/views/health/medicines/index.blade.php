<x-app-layout>
    @section('page-title', 'Medicine Records')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Medicine Records</h2>
            <a href="{{ route('health.medicines.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Medicine</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Medicine</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dosage</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Route</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Start</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">End</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reason</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($medicines as $med)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $med->animal) }}" class="text-green-600 hover:underline">{{ $med->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $med->medicine_name }}</td>
                    <td class="px-6 py-4 text-sm">{{ $med->dosage ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $med->route ? ucfirst($med->route) : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $med->start_date->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $med->end_date ? $med->end_date->format('M d, Y') : 'Ongoing' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $med->reason ?? '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="7" class="px-6 py-8 text-center text-gray-500">No medicine records.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $medicines->links() }}</div>
    </div>
</x-app-layout>
