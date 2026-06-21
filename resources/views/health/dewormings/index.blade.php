<x-app-layout>
    @section('page-title', 'Dewormings')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Deworming Records</h2>
            <a href="{{ route('health.dewormings.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Deworming</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Product</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dosage</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Next Due</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($dewormings as $dw)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $dw->animal) }}" class="text-green-600 hover:underline">{{ $dw->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $dw->product_name }}</td>
                    <td class="px-6 py-4 text-sm">{{ $dw->dosage ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $dw->date_administered->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $dw->next_due_date ? $dw->next_due_date->format('M d, Y') : '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="5" class="px-6 py-8 text-center text-gray-500">No deworming records yet.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $dewormings->links() }}</div>
    </div>
</x-app-layout>
