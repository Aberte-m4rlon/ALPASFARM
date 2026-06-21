<x-app-layout>
    @section('page-title', 'Animals')

    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Animals</h2>
            <a href="{{ route('animals.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Animal</a>
        </div>
    </x-slot>

    <!-- Filters -->
    <div class="bg-white rounded-lg shadow p-4 mb-6">
        <form method="GET" class="flex flex-wrap gap-4">
            <input type="text" name="search" placeholder="Search tag, name, breed..." value="{{ request('search') }}"
                class="rounded-lg border-gray-300 text-sm">
            <select name="type" class="rounded-lg border-gray-300 text-sm">
                <option value="">All Types</option>
                @foreach(['goat','sheep','cattle','pig','chicken','other'] as $type)
                    <option value="{{ $type }}" {{ request('type') === $type ? 'selected' : '' }}>{{ ucfirst($type) }}</option>
                @endforeach
            </select>
            <select name="status" class="rounded-lg border-gray-300 text-sm">
                <option value="">All Status</option>
                @foreach(['alive','sold','deceased','transferred'] as $status)
                    <option value="{{ $status }}" {{ request('status') === $status ? 'selected' : '' }}>{{ ucfirst($status) }}</option>
                @endforeach
            </select>
            <select name="gender" class="rounded-lg border-gray-300 text-sm">
                <option value="">All Gender</option>
                <option value="male" {{ request('gender') === 'male' ? 'selected' : '' }}>Male</option>
                <option value="female" {{ request('gender') === 'female' ? 'selected' : '' }}>Female</option>
            </select>
            <button type="submit" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 text-sm">Filter</button>
            <a href="{{ route('animals.index') }}" class="text-gray-500 px-4 py-2 text-sm hover:text-gray-700">Clear</a>
        </form>
    </div>

    <!-- Animals Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tag ID</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Breed</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Gender</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Weight</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($animals as $animal)
                <tr class="hover:bg-gray-50">
                    <td class="px-6 py-4 text-sm font-medium text-green-600">
                        <a href="{{ route('animals.show', $animal) }}">{{ $animal->tag_id }}</a>
                    </td>
                    <td class="px-6 py-4 text-sm text-gray-800">{{ $animal->name ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm text-gray-600">{{ ucfirst($animal->type) }}</td>
                    <td class="px-6 py-4 text-sm text-gray-600">{{ $animal->breed ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm">
                        <span class="px-2 py-1 rounded-full text-xs {{ $animal->gender === 'male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700' }}">
                            {{ ucfirst($animal->gender) }}
                        </span>
                    </td>
                    <td class="px-6 py-4 text-sm text-gray-600">{{ $animal->current_weight ? $animal->current_weight . ' kg' : '-' }}</td>
                    <td class="px-6 py-4 text-sm">
                        <span class="px-2 py-1 rounded-full text-xs
                            {{ $animal->status === 'alive' ? 'bg-green-100 text-green-700' : '' }}
                            {{ $animal->status === 'sold' ? 'bg-yellow-100 text-yellow-700' : '' }}
                            {{ $animal->status === 'deceased' ? 'bg-red-100 text-red-700' : '' }}
                            {{ $animal->status === 'transferred' ? 'bg-blue-100 text-blue-700' : '' }}
                        ">{{ ucfirst($animal->status) }}</span>
                    </td>
                    <td class="px-6 py-4 text-sm space-x-2">
                        <a href="{{ route('animals.show', $animal) }}" class="text-green-600 hover:text-green-800">View</a>
                        <a href="{{ route('animals.edit', $animal) }}" class="text-blue-600 hover:text-blue-800">Edit</a>
                        <a href="{{ route('animals.qrcode', $animal) }}" class="text-purple-600 hover:text-purple-800">QR</a>
                    </td>
                </tr>
                @empty
                <tr>
                    <td colspan="8" class="px-6 py-8 text-center text-gray-500">No animals found. <a href="{{ route('animals.create') }}" class="text-green-600 hover:underline">Add your first animal</a>.</td>
                </tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">
            {{ $animals->links() }}
        </div>
    </div>
</x-app-layout>
