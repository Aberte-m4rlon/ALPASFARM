<x-app-layout>
    @section('page-title', 'New Breeding Record')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">New Breeding Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('breeding.store') }}">
            @csrf
            <div class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Sire (Father) *</label>
                        <select name="sire_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="">Select Male</option>@foreach($sires as $s)<option value="{{ $s->id }}">{{ $s->tag_id }} - {{ $s->breed ?? ucfirst($s->type) }}</option>@endforeach
                        </select>@error('sire_id') <p class="text-red-500 text-xs mt-1">{{ $message }}</p> @enderror</div>
                    <div><label class="block text-sm font-medium text-gray-700">Dam (Mother) *</label>
                        <select name="dam_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="">Select Female</option>@foreach($dams as $d)<option value="{{ $d->id }}">{{ $d->tag_id }} - {{ $d->breed ?? ucfirst($d->type) }}</option>@endforeach
                        </select>@error('dam_id') <p class="text-red-500 text-xs mt-1">{{ $message }}</p> @enderror</div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Mating Date *</label>
                        <input type="date" name="mating_date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Expected Birth Date</label>
                        <input type="date" name="expected_birth_date" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Status *</label>
                    <select name="status" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="mated">Mated</option><option value="pregnant">Pregnant</option><option value="delivered">Delivered</option><option value="failed">Failed</option><option value="aborted">Aborted</option>
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="3" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('breeding.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
