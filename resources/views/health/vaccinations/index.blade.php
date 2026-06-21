<x-app-layout>
    @section('page-title', 'Vaccinations')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Vaccination Records</h2>
            <a href="{{ route('health.vaccinations.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Vaccination</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vaccine</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Next Due</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">By</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($vaccinations as $vax)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $vax->animal) }}" class="text-green-600 hover:underline">{{ $vax->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $vax->vaccine_name }}</td>
                    <td class="px-6 py-4 text-sm">{{ $vax->date_administered->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $vax->next_due_date ? $vax->next_due_date->format('M d, Y') : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $vax->administered_by ?? '-' }}</td>
                </tr>
                @empty
                <tr><td colspan="5" class="px-6 py-8 text-center text-gray-500">No vaccination records yet.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $vaccinations->links() }}</div>
    </div>
</x-app-layout>
