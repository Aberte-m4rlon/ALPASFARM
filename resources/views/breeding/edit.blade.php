<x-app-layout>
    @section('page-title', 'Edit Breeding')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Edit Breeding Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('breeding.update', $breeding) }}">
            @csrf @method('PUT')
            <div class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Sire *</label>
                        <select name="sire_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                            @foreach($sires as $s)<option value="{{ $s->id }}" {{ $breeding->sire_id == $s->id ? 'selected' : '' }}>{{ $s->tag_id }}</option>@endforeach
                        </select></div>
                    <div><label class="block text-sm font-medium text-gray-700">Dam *</label>
                        <select name="dam_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                            @foreach($dams as $d)<option value="{{ $d->id }}" {{ $breeding->dam_id == $d->id ? 'selected' : '' }}>{{ $d->tag_id }}</option>@endforeach
                        </select></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Mating Date *</label>
                        <input type="date" name="mating_date" value="{{ $breeding->mating_date->format('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Expected Birth</label>
                        <input type="date" name="expected_birth_date" value="{{ $breeding->expected_birth_date?->format('Y-m-d') }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Actual Birth Date</label>
                    <input type="date" name="actual_birth_date" value="{{ $breeding->actual_birth_date?->format('Y-m-d') }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Status *</label>
                    <select name="status" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['mated','pregnant','delivered','failed','aborted'] as $s)<option value="{{ $s }}" {{ $breeding->status === $s ? 'selected' : '' }}>{{ ucfirst($s) }}</option>@endforeach
                    </select></div>
                <div class="grid grid-cols-3 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Offspring Count</label>
                        <input type="number" name="offspring_count" value="{{ $breeding->offspring_count }}" min="0" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Live Births</label>
                        <input type="number" name="live_births" value="{{ $breeding->live_births }}" min="0" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Stillbirths</label>
                        <input type="number" name="stillbirths" value="{{ $breeding->stillbirths }}" min="0" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Complications</label>
                    <textarea name="complications" rows="2" class="mt-1 block w-full rounded-lg border-gray-300">{{ $breeding->complications }}</textarea></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300">{{ $breeding->notes }}</textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Update</button>
                <a href="{{ route('breeding.show', $breeding) }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
