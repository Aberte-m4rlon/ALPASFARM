<x-app-layout>
    @section('page-title', 'Edit Animal')

    <x-slot name="header">
        <h2 class="font-semibold text-xl text-gray-800">Edit {{ $animal->tag_id }}</h2>
    </x-slot>

    <div class="bg-white rounded-lg shadow p-6 max-w-4xl">
        <form method="POST" action="{{ route('animals.update', $animal) }}">
            @csrf
            @method('PUT')
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label class="block text-sm font-medium text-gray-700">Tag ID *</label>
                    <input type="text" name="tag_id" value="{{ old('tag_id', $animal->tag_id) }}" required class="mt-1 block w-full rounded-lg border-gray-300">
                    @error('tag_id') <p class="text-red-500 text-xs mt-1">{{ $message }}</p> @enderror
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Name</label>
                    <input type="text" name="name" value="{{ old('name', $animal->name) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Type *</label>
                    <select name="type" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['goat','sheep','cattle','pig','chicken','other'] as $type)
                            <option value="{{ $type }}" {{ old('type', $animal->type) === $type ? 'selected' : '' }}>{{ ucfirst($type) }}</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Breed</label>
                    <input type="text" name="breed" value="{{ old('breed', $animal->breed) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Gender *</label>
                    <select name="gender" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="male" {{ old('gender', $animal->gender) === 'male' ? 'selected' : '' }}>Male</option>
                        <option value="female" {{ old('gender', $animal->gender) === 'female' ? 'selected' : '' }}>Female</option>
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Date of Birth</label>
                    <input type="date" name="date_of_birth" value="{{ old('date_of_birth', $animal->date_of_birth?->format('Y-m-d')) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Current Weight (kg)</label>
                    <input type="number" step="0.01" name="current_weight" value="{{ old('current_weight', $animal->current_weight) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Color</label>
                    <input type="text" name="color" value="{{ old('color', $animal->color) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Pen Location</label>
                    <input type="text" name="pen_location" value="{{ old('pen_location', $animal->pen_location) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Status *</label>
                    <select name="status" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['alive','sold','deceased','transferred'] as $status)
                            <option value="{{ $status }}" {{ old('status', $animal->status) === $status ? 'selected' : '' }}>{{ ucfirst($status) }}</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Father</label>
                    <select name="father_id" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">None</option>
                        @foreach($males as $male)
                            <option value="{{ $male->id }}" {{ old('father_id', $animal->father_id) == $male->id ? 'selected' : '' }}>{{ $male->tag_id }}</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Mother</label>
                    <select name="mother_id" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">None</option>
                        @foreach($females as $female)
                            <option value="{{ $female->id }}" {{ old('mother_id', $animal->mother_id) == $female->id ? 'selected' : '' }}>{{ $female->tag_id }}</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Acquisition Date</label>
                    <input type="date" name="acquisition_date" value="{{ old('acquisition_date', $animal->acquisition_date?->format('Y-m-d')) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Acquisition Type *</label>
                    <select name="acquisition_type" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['born','purchased','donated','transferred'] as $atype)
                            <option value="{{ $atype }}" {{ old('acquisition_type', $animal->acquisition_type) === $atype ? 'selected' : '' }}>{{ ucfirst($atype) }}</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Purchase Price</label>
                    <input type="number" step="0.01" name="purchase_price" value="{{ old('purchase_price', $animal->purchase_price) }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
            </div>
            <div class="mt-6">
                <label class="block text-sm font-medium text-gray-700">Notes</label>
                <textarea name="notes" rows="3" class="mt-1 block w-full rounded-lg border-gray-300">{{ old('notes', $animal->notes) }}</textarea>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Update Animal</button>
                <a href="{{ route('animals.show', $animal) }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
