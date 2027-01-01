# KNMI Config Export / Import

The Beheer menu (gear icon, auth-gated) allows exporting and importing dataset + report configuration as JSON files. This makes configs portable across environments (dev → prod, or into bbqweer.eu).

## What gets exported

One JSON file per dataset, containing:

```json
{
  "version": "1.0",
  "exportedAt": "2026-04-19T12:00:00.000Z",
  "dataset": {
    "id": 3,
    "code": "temperatuur",
    "name": "Temperatuur",
    "category_id": 1,
    "category_code": "meetgegevens",
    "category_name": "Meetgegevens",
    "chartYn": 1,
    "anychart_config": "{...}",
    "chartjs_config": "{...}",
    "sort_order": 10
  },
  "reports": [
    {
      "name": "Temperatuur dag",
      "timebase": "dag",
      "query": "SELECT ...<#SELECTIONS>",
      "input_station": 1,
      "input_jaar": 1,
      "input_maand": 1,
      "input_dag": 0,
      "fieldName_station": "s.code",
      "fieldName_jaar": "YEAR(datum)",
      "fieldName_maand": "MONTH(datum)",
      "fieldName_dag": null,
      "anychart_config": null,
      "chartjs_config": null,
      "sort_order": 10
    }
  ]
}
```

**Not exported**: `id` fields (resolved by `code`/`timebase` on import), `dataset_id` FK.

## How to export

1. Select a dataset in the KNMI data page
2. Open Beheer menu → **Save Config**
3. Downloads `knmi-<dataset-name>-config.json`

Config files are stored in `database/knmi reports/` in the repo (one file per dataset).

## How to import

1. Open Beheer menu → **Load Config**
2. Select a JSON file — import runs immediately

### What happens during import

**Category resolution** (uses `category_code` as business key):
- If `category_code` exists → use that category's id
- If not → auto-create the category, then proceed

**Dataset resolution** (uses `dataset.code` as business key):
- If a dataset with that `code` exists → `PUT /api/knmi-reports/datasets/:id` (update)
- If not → `POST /api/knmi-reports/datasets` (create)

**Report resolution** (uses `timebase` as business key within the dataset):
- If a report with that `timebase` already exists for this dataset → `PUT /api/knmi-reports/reports/:id` (update)
- If not → `POST /api/knmi-reports/reports` (create)

All report upserts run in parallel via `forkJoin`, then datasets are reloaded and the current view re-executes automatically.

## Business keys (portability)

| Object   | Business key               | Why not id?                          |
|----------|----------------------------|--------------------------------------|
| Category | `code`                     | ids differ between dev and prod      |
| Dataset  | `code`                     | ids differ between dev and prod      |
| Report   | `timebase` within dataset  | only one report per timebase allowed |

## Config files in the repo

Stored in `database/knmi reports/`:

| File | Dataset |
|------|---------|
| `knmi-temperatuur-config.json` | Temperatuur (etmgeg/uurgeg) |
| `knmi-neerslag-config.json` | Neerslag (neerslaggeg) |
| `knmi-zonneschijn-config.json` | Zonneschijn (etmgeg) |
| `knmi-sneeuw-config.json` | Sneeuwdek (neerslaggeg, SX field) |

After editing chart config via Beheer → Edit Chart.js, always do **Save Config** and commit the updated JSON so the config is version-controlled.

## Deploying to a new environment

1. Create the KNMI schema and run the DDL
2. Start the app and log in as admin
3. For each config file in `database/knmi reports/`: Beheer → Load Config
4. Categories and datasets are created automatically if missing

## Chart.js config format (`chartjs_config`)

Stored as a JSON string on `datasets.chartjs_config` or `reports.chartjs_config` (report-level overrides dataset-level). Used by `my-knmi-chartjs`.

```json
{
  "type": "bar",
  "unit": "mm",
  "xAxis": { "title": "Dag" },
  "yAxis": {
    "title": null,
    "scale": {
      "chartMin": 0, "chartMax": 120, "majorTick": 10, "minorTick": 2,
      "monthlyChartMin": 0, "monthlyChartMax": 450, "monthlyMajorTick": 50, "monthlyMinorTick": 10,
      "yearlyChartMin": 0, "yearlyChartMax": 1500, "yearlyMajorTick": 100, "yearlyMinorTick": 25
    }
  },
  "data": {
    "datasets": [
      { "dataField": "rh", "label": "RH (mm)", "borderColor": "rgb(75, 192, 192)", "skipZero": true },
      { "type": "line", "dataField": "rh_norm", "label": "RH Norm", "borderColor": "rgb(166, 166, 166)" }
    ]
  }
}
```

- `unit` is shown after the y-axis labels and the tooltip values; `xAxis.title` only on the `dag` timebase.
- `majorTick` gets a label, `minorTick` only a faint grid line. The `monthly*` and `yearly*` keys override on those timebases.
- `skipZero: true` leaves `0` values out (rain, snow, sunshine).
- Other dataset keys are passed on to Chart.js as they are.

The `anychart_config` columns and JSON fields are left over from the AnyChart output (removed in 2027-01); the app no longer reads them.
