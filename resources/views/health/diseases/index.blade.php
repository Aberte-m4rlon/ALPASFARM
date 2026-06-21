<x-app-layout>
    @section('page-title', 'Disease Records')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Disease Records</h2>
            <a href="{{ route('health.diseases.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Disease</a>
        </div>
    </x-slot>
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Animal</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Disease</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Severity</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Diagnosed</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Outcome</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($diseases as $d)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $d->animal) }}" class="text-green-600 hover:underline">{{ $d->animal->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $d->disease_name }}</td>
                    <td class="px-6 py-4 text-sm"><span class="px-2 py-1 rounded-full text-xs {{ $d->severity === 'critical' ? 'bg-red-100 text-red-600' : ($d->severity === 'severe' ? 'bg-orange-100 text-orange-600' : 'bg-yellow-100 text-yellow-600') }}">{{ ucfirst($d->severity) }}</span></td>
                    <td class="px-6 py-4 text-sm">{{ $d->date_diagnosed->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm"><span class="px-2 py-1 rounded-full text-xs {{ $d->outcome === 'recovered' ? 'bg-green-100 text-green-600' : 'bg-yellow-100 text-yellow-600' }}">{{ ucfirst($d->outcome) }}</span></td>
                </tr>
                @empty
                <tr><td colspan="5" class="px-6 py-8 text-center text-gray-500">No disease records.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $diseases->links() }}</div>
    </div>
</x-app-layout>
