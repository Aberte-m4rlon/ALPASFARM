<x-app-layout>
    @section('page-title', 'Vet Visits')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Vet Visit Records</h2>
            <a href="{{ route('health.vet-visits.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Visit</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vet</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reason</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cost</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Follow-up</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($vetVisits as $v)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $v->animal) }}" class="text-green-600 hover:underline">{{ $v->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $v->visit_date->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $v->vet_name ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $v->reason }}</td>
                    <td class="px-6 py-4 text-sm">{{ $v->cost ? number_format($v->cost, 2) : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $v->follow_up_date ? $v->follow_up_date->format('M d, Y') : '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="6" class="px-6 py-8 text-center text-gray-500">No vet visit records.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $vetVisits->links() }}</div>
    </div>
</x-app-layout>
