---
name: testing-alpasfarm
description: Test the ALPASFARM livestock management system end-to-end. Use when verifying any of the 12 features (animal CRUD, health monitoring, breeding, weight prediction, QR codes, feed, mortality, financial, tasks, inventory, environment, lineage, recommendations).
---

# Testing ALPASFARM

## Prerequisites
- PHP 8.1+, MySQL, Composer installed
- Database `alpasfarm` created with user credentials configured in `.env`

## Environment Setup

```bash
cd /path/to/ALPASFARM
composer install
cp .env.example .env  # if .env doesn't exist
php artisan key:generate
php artisan migrate
php artisan serve --port=8000 &
```

## Devin Secrets Needed
None required - the app uses local MySQL with credentials in `.env`.

## Test User Setup
Register via `http://localhost:8000/register` or use tinker:
```bash
php artisan tinker --execute="
\App\Models\User::create(['name'=>'Test','email'=>'test@test.com','password'=>bcrypt('password123')]);
"
```

## Key Test Flows

### 1. Animal CRUD + QR Code
- Navigate to `/animals` > `+ Add Animal`
- Fill: Tag ID, Name, Type (goat/sheep/cattle), Breed, Weight, Status
- Verify: profile page shows correct data, QR code page at `/animals/{id}/qr-code` renders SVG

### 2. Health Monitoring - Vaccination
- Navigate to `/health/vaccinations/create`
- Select animal, enter vaccine name, set next due date within 7 days
- Verify: vaccination appears in table, alert badge in navbar increments
- Check `/health/alerts` for auto-generated "Vaccination Due" alert

### 3. AI Weight Prediction
- Add 3+ weight records for an animal (use tinker for speed):
  ```bash
  php artisan tinker --execute="
  use App\Models\WeightRecord;
  WeightRecord::create(['animal_id'=>1,'weight'=>15,'recorded_date'=>now()->subDays(90)]);
  WeightRecord::create(['animal_id'=>1,'weight'=>20,'recorded_date'=>now()->subDays(45)]);
  WeightRecord::create(['animal_id'=>1,'weight'=>25,'recorded_date'=>now()]);
  "
  ```
- Navigate to `/weight/{animal_id}`
- Verify: Growth chart renders, daily_gain > 0, predicted market-ready dates shown

### 4. Financial Dashboard
- Add income/expense records (via UI or tinker)
- Navigate to `/financial`
- Verify: Monthly Income, Monthly Expenses, Monthly Profit calculated correctly
- Verify: Bar chart (Monthly Profit Trend) and doughnut chart (Expense Breakdown) render

### 5. All Pages Render
Navigate to each URL and verify no 500 errors:
- `/dashboard`, `/animals`, `/health`, `/breeding`, `/weight`
- `/feed`, `/mortality`, `/financial`, `/tasks`, `/inventory`
- `/environmental`, `/lineage`, `/recommendations`

## Known Issues & Workarounds
- **Date inputs**: Browser date fields may not accept typed dates correctly. Use JavaScript via console to set date values: `document.querySelector('input[name="date_field"]').value = '2026-01-15'`
- **Recommendation icons**: Icon names might render as text ("shield", "scale") instead of emoji. This is cosmetic and doesn't affect functionality.
- **LineageController pagination**: If lineage page errors with "Method links() does not exist", change `->get()` to `->paginate(20)` in `LineageController::index()`

## Tips
- Use `php artisan tinker` to quickly seed test data instead of filling forms for every record
- Check `/health/alerts` after creating vaccinations/dewormings with near-future due dates to verify auto-alert generation
- The Smart Recommendations page (`/recommendations`) aggregates data from multiple features - test it last after creating animals, vaccinations, and weight records
- Dashboard (`/dashboard`) also aggregates cross-feature data - good for final verification