<x-app-layout>
    @section('page-title', 'Add Expense')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Record Expense</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('financial.expense.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Category *</label>
                    <select name="category" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['feed','medicine','veterinary','equipment','labor','maintenance','utilities','transport','other'] as $cat)
                            <option value="{{ $cat }}">{{ ucfirst($cat) }}</option>
                        @endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Description *</label>
                    <input type="text" name="description" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Amount *</label>
                        <input type="number" step="0.01" name="amount" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Date *</label>
                        <input type="date" name="date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Animal (if applicable)</label>
                    <select name="animal_id" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">None</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }}</option>@endforeach
                    </select></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Vendor Name</label>
                        <input type="text" name="vendor_name" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Receipt Number</label>
                        <input type="text" name="receipt_number" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700">Save</button>
                <a href="{{ route('financial.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
