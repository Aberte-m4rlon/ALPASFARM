<x-app-layout>
    @section('page-title', 'Breeding Management')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Breeding Management</h2>
            <a href="{{ route('breeding.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ New Breeding Record</a>
        </div>
    </x-slot>

    <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-gray-800">{{ $totalBreedings }}</p>
            <p class="text-sm text-gray-500">Total Breedings</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-green-600">{{ $successfulBreedings }}</p>
            <p class="text-sm text-gray-500">Successful</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-blue-600">{{ $pregnantNow }}</p>
            <p class="text-sm text-gray-500">Currently Pregnant</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-purple-600">{{ $successRate }}%</p>
            <p class="text-sm text-gray-500">Success Rate</p>
        </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sire</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dam</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Mating Date</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Expected Birth</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Offspring</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($records as $r)
                <tr>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $r->sire) }}" class="text-green-600 hover:underline">{{ $r->sire->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm"><a href="{{ route('animals.show', $r->dam) }}" class="text-green-600 hover:underline">{{ $r->dam->tag_id }}</a></td>
                    <td class="px-6 py-4 text-sm">{{ $r->mating_date->format('M d, Y') }}</td>
                    <td class="px-6 py-4 text-sm">{{ $r->expected_birth_date ? $r->expected_birth_date->format('M d, Y') : '-' }}</td>
                    <td class="px-6 py-4 text-sm"><span class="px-2 py-1 rounded-full text-xs
                        {{ $r->status === 'delivered' ? 'bg-green-100 text-green-600' : '' }}
                        {{ $r->status === 'pregnant' ? 'bg-blue-100 text-blue-600' : '' }}
                        {{ $r->status === 'mated' ? 'bg-yellow-100 text-yellow-600' : '' }}
                        {{ $r->status === 'failed' ? 'bg-red-100 text-red-600' : '' }}
                        {{ $r->status === 'aborted' ? 'bg-red-100 text-red-600' : '' }}
                    ">{{ ucfirst($r->status) }}</span></td>
                    <td class="px-6 py-4 text-sm">{{ $r->offspring_count ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm space-x-2">
                        <a href="{{ route('breeding.show', $r) }}" class="text-green-600 hover:text-green-800">View</a>
                        <a href="{{ route('breeding.edit', $r) }}" class="text-blue-600 hover:text-blue-800">Edit</a>
                    </td>
                </tr>
                @empty
                <tr><td colspan="7" class="px-6 py-8 text-center text-gray-500">No breeding records yet.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $records->links() }}</div>
    </div>
</x-app-layout>
