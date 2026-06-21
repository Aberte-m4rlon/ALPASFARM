<x-app-layout>
    @section('page-title', 'Breeding Details')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Breeding Record Details</h2></x-slot>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Breeding Information</h3>
            <dl class="space-y-3">
                <div class="flex justify-between"><dt class="text-gray-500">Sire</dt><dd><a href="{{ route('animals.show', $breeding->sire) }}" class="text-green-600 hover:underline">{{ $breeding->sire->tag_id }}</a></dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Dam</dt><dd><a href="{{ route('animals.show', $breeding->dam) }}" class="text-green-600 hover:underline">{{ $breeding->dam->tag_id }}</a></dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Mating Date</dt><dd>{{ $breeding->mating_date->format('M d, Y') }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Expected Birth</dt><dd>{{ $breeding->expected_birth_date ? $breeding->expected_birth_date->format('M d, Y') : '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Actual Birth</dt><dd>{{ $breeding->actual_birth_date ? $breeding->actual_birth_date->format('M d, Y') : '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Status</dt><dd><span class="px-2 py-1 rounded-full text-xs {{ $breeding->status === 'delivered' ? 'bg-green-100 text-green-600' : 'bg-blue-100 text-blue-600' }}">{{ ucfirst($breeding->status) }}</span></dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Offspring Count</dt><dd>{{ $breeding->offspring_count ?? '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Live Births</dt><dd>{{ $breeding->live_births ?? '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Stillbirths</dt><dd>{{ $breeding->stillbirths ?? '-' }}</dd></div>
            </dl>
            <div class="mt-4 flex gap-2">
                <a href="{{ route('breeding.edit', $breeding) }}" class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm">Edit</a>
            </div>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Offspring</h3>
            @forelse($breeding->offspring as $child)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <a href="{{ route('animals.show', $child->animal) }}" class="text-green-600 hover:underline">{{ $child->animal->tag_id }}</a>
                    <span class="text-sm text-gray-500">{{ $child->birth_weight ? $child->birth_weight . ' kg' : '-' }} - {{ ucfirst($child->health_at_birth) }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No offspring recorded yet.</p>
            @endforelse
        </div>
    </div>
</x-app-layout>
