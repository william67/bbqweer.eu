import { Component, OnInit, OnDestroy, ElementRef, inject, viewChild, signal } from '@angular/core';
import { MenuItem } from 'src/app/ui/menu-item';
import { forkJoin, Observable } from 'rxjs';
import { AuthService } from 'src/app/services/auth.service';
import { ExcelExportService } from 'src/app/services/excel-export.service';
import { KnmiReportsService } from 'src/app/services/knmi-reports.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { MessageServiceWrapper } from 'src/app/services/message.service';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { SelectComponent } from '../../ui/select.component';
import { FormsModule } from '@angular/forms';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { MatDivider } from '@angular/material/divider';
import { MyKnmiTableComponent } from '../../components/my-knmi-table/my-knmi-table.component';
import { MyKnmiChartjsComponent } from '../../components/my-knmi-chartjs/my-knmi-chartjs.component';
import { DialogComponent } from '../../ui/dialog.component';
import { MatFormField, MatInput } from '@angular/material/input';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatTooltip } from '@angular/material/tooltip';

const SETTINGS_KEY = 'knmidata-settings';

// All 8 filter types — fieldKey / inputKey map to columns on reports
const FILTER_TYPES = [
    { type: 'station',         fieldKey: 'fieldName_station',         inputKey: 'input_station',         label: 'Station',         plural: 'stations',          hasSearch: true,  width: '200px' },
    { type: 'neerslagstation', fieldKey: 'fieldName_neerslagstation',  inputKey: 'input_neerslagstation',  label: 'Neerslagstation', plural: 'neerslagstations',  hasSearch: true,  width: '200px' },
    { type: 'jaar',            fieldKey: 'fieldName_jaar',            inputKey: 'input_jaar',            label: 'Jaar',            plural: 'jaren',             hasSearch: false, width: '110px' },
    { type: 'maand',           fieldKey: 'fieldName_maand',           inputKey: 'input_maand',           label: 'Maand',           plural: 'maanden',           hasSearch: false, width: '160px' },
    { type: 'week',            fieldKey: 'fieldName_week',            inputKey: 'input_week',            label: 'Week',            plural: 'weken',             hasSearch: false, width: '110px' },
    { type: 'dag',             fieldKey: 'fieldName_dag',             inputKey: 'input_dag',             label: 'Dag',             plural: 'dagen',             hasSearch: false, width: '110px' },
    { type: 'seizoen',         fieldKey: 'fieldName_seizoen',         inputKey: 'input_seizoen',         label: 'Seizoen',         plural: 'seizoenen',         hasSearch: false, width: '130px' },
    { type: 'decade',          fieldKey: 'fieldName_decade',          inputKey: 'input_decade',          label: 'Decade',          plural: 'decaden',           hasSearch: false, width: '110px' },
];

@Component({
    selector: 'app-knmidata',
    templateUrl: './knmidata.component.html',
    styleUrls: ['./knmidata.component.css'],
    host: { '[class.fill-height]': "outputMode() === 'chartjs'" },
    imports: [MatButton, MatIcon, SelectComponent, FormsModule, MatMenuTrigger, MatMenu, MatDivider, MatMenuItem, MyKnmiTableComponent, MyKnmiChartjsComponent, DialogComponent, MatFormField, MatInput, MatCheckbox, MatTooltip]
})
export class KnmiDataComponent implements OnInit, OnDestroy {
    authService = inject(AuthService);
    private svc = inject(KnmiReportsService);
    private excelExportService = inject(ExcelExportService);
    private localStorage = inject(LocalStorageService);
    private messageService = inject(MessageServiceWrapper);

    readonly filtersOpen = signal(true);

    readonly configFileInput = viewChild.required<ElementRef<HTMLInputElement>>('configFileInput');

    private style!: HTMLStyleElement;

    // data from API
    readonly datasets = signal<any[]>([]);
    readonly stations = signal<any[]>([]);
    readonly neerslagstations = signal<any[]>([]);
    readonly categories = signal<any[]>([]);

    // selections
    readonly selectedCategoryId = signal<number | null>(null);
    readonly selectedDatasetId = signal<number | null>(null);
    readonly selectedTimebase = signal<string | null>(null);

    // raw result + fieldName_*-driven filters
    readonly rawRows = signal<any[]>([]);
    readonly filterValues = signal<Record<string, any>>({});
    readonly filterOptions = signal<Record<string, { value: any; label: string }[]>>({});

    // output
    readonly outputMode = signal<'table' | 'chartjs'>('table');
    readonly loading = signal(false);
    readonly errorMessage = signal<string | null>(null);
    readonly importStatus = signal<string | null>(null);
    readonly timebase = signal<string | null>(null);
    readonly chartjsConfig = signal<string | null>(null);

    // static options for mandatory filter dropdowns (shown before data loads)
    readonly maanden = [
        { value: 1,  label: 'Januari' },  { value: 2,  label: 'Februari' },
        { value: 3,  label: 'Maart' },    { value: 4,  label: 'April' },
        { value: 5,  label: 'Mei' },      { value: 6,  label: 'Juni' },
        { value: 7,  label: 'Juli' },     { value: 8,  label: 'Augustus' },
        { value: 9,  label: 'September' },{ value: 10, label: 'Oktober' },
        { value: 11, label: 'November' }, { value: 12, label: 'December' },
    ];
    readonly seizoenen = [
        { value: 'W', label: 'Winter' }, { value: 'L', label: 'Lente' },
        { value: 'Z', label: 'Zomer' },  { value: 'H', label: 'Herfst' },
    ];
    private readonly staticYears   = Array.from({ length: new Date().getFullYear() - 1900 }, (_, i) => ({ value: new Date().getFullYear() - i, label: String(new Date().getFullYear() - i) }));
    private readonly staticWeken   = Array.from({ length: 53 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
    private readonly staticDagen   = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
    private readonly staticDecades = [1, 2, 3].map(v => ({ value: v, label: String(v) }));

    // exposed to template for Edit Report dialog
    readonly filterTypes = FILTER_TYPES;
    readonly reportColumnOptions = signal<{ value: string; label: string }[]>([]);
    private _reportColumns: string[] = [];
    get reportColumns(): string[] { return this._reportColumns; }
    set reportColumns(cols: string[]) {
        this._reportColumns = cols;
        this.reportColumnOptions.set(cols.map(c => ({ value: c, label: c })));
    }

    // timebase display labels
    readonly timebaseLabels: Record<string, string> = {
        uur: 'Uur', dag: 'Dag', week: 'Week',
        maand: 'Maand', seizoen: 'Seizoen', decade: 'Decade', jaar: 'Jaar', overzicht: 'Overzicht'
    };
    readonly timebaseOptions = Object.entries(this.timebaseLabels)
        .map(([value, label]) => ({ value, label }));

    readonly adminMenuItems = signal<MenuItem[]>([]);

    private updateAdminMenu() {
        const hasCat = !!this.selectedCategoryId();
        const hasDs  = !!this.selectedDataset;
        const hasRp  = !!this.selectedReport;
        this.adminMenuItems.set([
            { label: 'Nieuwe categorie',  icon: 'add',        command: () => this.openNewCategory() },
            { label: 'Bewerk categorie',  icon: 'edit',      command: () => this.openEditCategory(),        disabled: !hasCat },
            { separator: true },
            { label: 'Nieuw dataset',     icon: 'add',        command: () => this.openNewDataset() },
            { label: 'Edit Dataset',      icon: 'edit',      command: () => this.openEditDataset(),         disabled: !hasDs },
            { label: 'Edit Chart.js',     icon: 'show_chart',  command: () => this.openEditDatasetChartjs(),  disabled: !hasDs },
            { separator: true },
            { label: 'Nieuw rapport',     icon: 'add',        command: () => this.openNewReport(),           disabled: !hasDs },
            { label: 'Edit Report',       icon: 'edit',      command: () => this.openEditReport(),          disabled: !hasRp },
            { label: 'Edit Query',        icon: 'database',    command: () => this.openEditQuery(),           disabled: !hasRp },
            { label: 'Edit Chart.js',     icon: 'show_chart',  command: () => this.openEditChartjs(),         disabled: !hasRp },
            { separator: true },
            { label: 'Save Config',       icon: 'download',    command: () => this.saveConfig(),              disabled: !hasDs },
            { label: 'Load Config',       icon: 'folder_open', command: () => this.configFileInput().nativeElement.click() },
        ]);
    }

    // new/edit category dialogs
    readonly newCategoryVisible = signal(false);
    readonly newCategorySaving = signal(false);
    readonly newCategory = signal<any>({});
    readonly editCategoryVisible = signal(false);
    readonly editCategory = signal<any>({});

    // new/edit dataset dialogs
    readonly newDatasetVisible = signal(false);
    readonly newDatasetSaving = signal(false);
    readonly newDataset = signal<any>({});
    readonly editDatasetVisible = signal(false);
    readonly editDataset = signal<any>({});

    // edit report/query/chart dialogs
    readonly editReportIsNew = signal(false);
    readonly editReportVisible = signal(false);
    readonly editQueryVisible = signal(false);
    readonly editChartjsVisible = signal(false);
    readonly editDatasetChartjsVisible = signal(false);
    readonly editSaving = signal(false);
    readonly editReport = signal<any>({});
    readonly editQueryText = signal('');
    readonly editChartjsText = signal('');
    readonly editDatasetChartjsText = signal('');

    // Settings dialog
    readonly settingsDialogVisible = signal(false);
    readonly settingsModel = signal<any>({});

    ngOnInit() {
        this.removeLayoutResponsive();
        this.updateAdminMenu();
        this.svc.getCategories().subscribe(data => { this.categories.set(data); });
        this.svc.getStations().subscribe(data => { this.stations.set(data); });
        this.svc.getNeerslagStations().subscribe(data => { this.neerslagstations.set(data); });
        this.svc.getDatasets().subscribe(data => {
            this.datasets.set(data);
            this.applyStoredDefaults();
        });
    }

    // ── Settings ───────────────────────────────────────────────────────────────

    openSettingsDialog() {
        const stored = this.localStorage.getData(SETTINGS_KEY);
        const settings = stored ? JSON.parse(stored) : {};
        if (settings.outputMode === 'anychart') settings.outputMode = 'chartjs';
        this.settingsModel.set(settings);
        this.settingsDialogVisible.set(true);
    }

    saveSettings() {
        this.localStorage.saveData(SETTINGS_KEY, JSON.stringify(this.settingsModel()));
        this.settingsDialogVisible.set(false);
        this.messageService.showMessage('success', 'Instellingen opgeslagen', '');
    }

    // ── Derived state ──────────────────────────────────────────────────────────

    get filteredDatasets(): any[] {
        return this.selectedCategoryId()
            ? this.datasets().filter(d => d.category_id === this.selectedCategoryId())
            : this.datasets();
    }

    onCategoryChange() {
        if (this.selectedDatasetId() && !this.filteredDatasets.find(d => d.id === this.selectedDatasetId())) {
            this.selectedDatasetId.set(null);
            this.selectedTimebase.set(null);
            this.resetData();
        }
        this.updateAdminMenu();
    }

    get selectedDataset(): any {
        return this.datasets().find(d => d.id === this.selectedDatasetId()) ?? null;
    }

    get availableTimebases(): any[] {
        return this.selectedDataset?.timebases ?? [];
    }

    get selectedReport(): any {
        return this.availableTimebases.find(r => r.timebase === this.selectedTimebase()) ?? null;
    }

    // Active filters derived from fieldName_* columns on the report
    get activeFilters(): { type: string; fieldKey: string; inputKey: string; label: string; plural: string; hasSearch: boolean; width: string; fieldName: string; isMandatory: boolean }[] {
        const r = this.selectedReport;
        if (!r) return [];
        return FILTER_TYPES
            .filter(ft => !!r[ft.fieldKey])
            .map(ft => ({ ...ft, fieldName: r[ft.fieldKey] as string, isMandatory: !!r[ft.inputKey] }));
    }

    get canExecute(): boolean {
        if (!this.selectedReport) return false;
        return this.activeFilters
            .filter(f => f.isMandatory)
            .every(f => this.filterValues()[f.type] != null);
    }

    // client-side filtered rows — mandatory filters already applied server-side
    readonly filteredRows = signal<any[]>([]);

    private recomputeFilteredRows() {
        const optionals = this.activeFilters.filter(f => !f.isMandatory);
        if (!optionals.length) {
            this.filteredRows.set(this.rawRows());
            return;
        }
        this.filteredRows.set(this.rawRows().filter(row =>
            optionals.every(f => {
                const val = this.filterValues()[f.type];
                if (val == null) return true;
                // if the value isn't in the available options, ignore the filter
                const opts = this.filterOptions()[f.type] || [];
                if (opts.length && !opts.find((o: any) => String(o.value) === String(val))) return true;
                return String(row[f.fieldName]) === String(val);
            })
        ));
    }

    private resetData() {
        this.rawRows.set([]);
        this.filteredRows.set([]);
        this.filterOptions.set({});
        this.errorMessage.set(null);
    }

    // Build options for mandatory filters from static lists (shown before data loads)
    private buildMandatoryFilterOptions() {
        for (const f of this.activeFilters.filter(af => af.isMandatory)) {
            this.setFilterOptions(f.type, this.getStaticOptions(f.type));
        }
    }

    private setFilterOptions(type: string, options: { value: any; label: string }[]) {
        this.filterOptions.update(all => ({ ...all, [type]: options }));
    }

    private getStaticOptions(type: string): { value: any; label: string }[] {
        switch (type) {
            case 'station':         return this.stations().map(s => ({ value: s.code, label: s.omschrijving }));
            case 'neerslagstation': return this.neerslagstations().map(s => ({ value: s.code, label: s.omschrijving }));
            case 'jaar':            return this.staticYears;
            case 'maand':           return this.maanden;
            case 'week':            return this.staticWeken;
            case 'dag':             return this.staticDagen;
            case 'seizoen':         return this.seizoenen;
            case 'decade':          return this.staticDecades;
            default:                return [];
        }
    }

    // Build options for optional filters from distinct values in rawRows
    private buildOptionalFilterOptions() {
        for (const f of this.activeFilters.filter(af => !af.isMandatory)) {
            const raw      = this.rawRows().map(r => r[f.fieldName]).filter(v => v != null);
            const distinct = [...new Set(raw)].sort((a: any, b: any) => (a > b ? 1 : -1));

            if (f.type === 'station') {
                const set = new Set(distinct.map(String));
                this.setFilterOptions(f.type, this.stations()
                    .filter(s => set.has(String(s.code)))
                    .map(s => ({ value: s.code, label: s.omschrijving })));
            } else if (f.type === 'neerslagstation') {
                const set = new Set(distinct.map(String));
                this.setFilterOptions(f.type, this.neerslagstations()
                    .filter(s => set.has(String(s.code)))
                    .map(s => ({ value: s.code, label: s.omschrijving })));
            } else if (f.type === 'maand') {
                const set = new Set(distinct.map(Number));
                this.setFilterOptions(f.type, this.maanden.filter(m => set.has(m.value)));
            } else if (f.type === 'seizoen') {
                const set = new Set(distinct.map(String));
                this.setFilterOptions(f.type, this.seizoenen.filter(s => set.has(s.value)));
            } else {
                this.setFilterOptions(f.type, distinct.map((v: any) => ({ value: v, label: String(v) })));
            }
        }
    }

    // ── Selection handlers ─────────────────────────────────────────────────────

    onDatasetChange() {
        const prevTimebase = this.selectedTimebase();
        this.errorMessage.set(null);
        if (this.availableTimebases.length > 0) {
            const keepTimebase    = prevTimebase && this.availableTimebases.find((t: any) => t.timebase === prevTimebase);
            this.selectedTimebase.set(keepTimebase ? prevTimebase : this.availableTimebases[0].timebase);
            this.buildMandatoryFilterOptions();
            this.refreshChartConfig();
            if (this.canExecute) this.execute();
        } else {
            this.selectedTimebase.set(null);
        }
        this.updateAdminMenu();
    }

    onTimebaseChange(timebase: string) {
        this.selectedTimebase.set(timebase);
        this.errorMessage.set(null);
        this.resetFilterValues();
        this.buildMandatoryFilterOptions();
        this.refreshChartConfig();
        if (this.canExecute) this.execute();
        this.updateAdminMenu();
    }

    private resetFilterValues() {
        const now = new Date();
        this.filterValues.set({
            jaar:  now.getFullYear(),
            maand: now.getMonth() + 1,
        });
        const stored = this.localStorage.getData(SETTINGS_KEY);
        if (stored) {
            try {
                const { station, neerslagstation } = JSON.parse(stored);
                if (station)         this.filterValues.update(v => ({ ...v, station }));
                if (neerslagstation) this.filterValues.update(v => ({ ...v, neerslagstation }));
            } catch { /* ignore */ }
        }
    }

    private refreshChartConfig() {
        const ds = this.selectedDataset;
        const rp = this.selectedReport;
        this.chartjsConfig.set(rp?.chartjs_config  || ds?.chartjs_config  || null);
    }

    onFilterChange(type: string) {
        const f = this.activeFilters.find(af => af.type === type);
        if (f?.isMandatory) {
            // keep old rows visible during load — execute() replaces them atomically on response
            if (this.canExecute) this.execute();
        } else {
            this.recomputeFilteredRows();
        }
    }

    // ── Execute — one backend call per report, optional filters applied client-side

    execute() {
        if (!this.selectedReport) return;
        this.loading.set(true);
        this.errorMessage.set(null);

        const body: any = { reportId: this.selectedReport.id };
        for (const f of this.activeFilters) {
            if (f.isMandatory && this.filterValues()[f.type] != null) {
                body[f.type] = this.filterValues()[f.type];
            }
        }

        this.svc.execute(body).subscribe({
            next: (result: any) => {
                this.loading.set(false);
                this.rawRows.set(result.rows || []);
                this.timebase.set(result.timebase || null);
                this.buildOptionalFilterOptions();
                this.recomputeFilteredRows();
            },
            error: (err: any) => {
                this.loading.set(false);
                this.errorMessage.set(err.error?.error || err.message || 'Er is een fout opgetreden');
            }
        });
    }

    // ── New/edit categories ────────────────────────────────────────────────────

    openNewCategory() {
        this.newCategory.set({ name: '', sort_order: 0 });
        this.newCategoryVisible.set(true);
    }

    saveNewCategory() {
        if (!this.newCategory().name) return;
        this.newCategorySaving.set(true);
        this.svc.createCategory(this.newCategory()).subscribe({
            next: (res: any) => {
                this.newCategorySaving.set(false);
                this.newCategoryVisible.set(false);
                this.svc.getCategories().subscribe(data => {
                    this.categories.set(data);
                    this.selectedCategoryId.set(res.id);
                    this.updateAdminMenu();
                });
            },
            error: (err: any) => { this.newCategorySaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    openEditCategory() {
        const cat = this.categories().find(c => c.id === this.selectedCategoryId());
        if (!cat) return;
        this.editCategory.set({ id: cat.id, code: cat.code || '', name: cat.name, sort_order: cat.sort_order ?? 0 });
        this.editCategoryVisible.set(true);
    }

    saveEditCategory() {
        const { id, ...body } = this.editCategory();
        this.editSaving.set(true);
        this.svc.updateCategory(id, body).subscribe({
            next: () => {
                this.editSaving.set(false);
                this.editCategoryVisible.set(false);
                const cat = this.categories().find(c => c.id === id);
                if (cat) Object.assign(cat, body);
            },
            error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    // ── New/edit datasets ──────────────────────────────────────────────────────

    openNewDataset() {
        this.newDataset.set({ code: '', name: '', category_id: this.selectedCategoryId() ?? null, chartYn: false, sort_order: 0 });
        this.newDatasetVisible.set(true);
    }

    saveNewDataset() {
        if (!this.newDataset().name) return;
        this.newDatasetSaving.set(true);
        this.svc.createDataset(this.newDataset()).subscribe({
            next: (res: any) => {
                this.newDatasetSaving.set(false);
                this.newDatasetVisible.set(false);
                this.svc.getDatasets().subscribe(data => {
                    this.datasets.set(data);
                    this.selectedDatasetId.set(res.id);
                    this.onDatasetChange();
                });
            },
            error: (err: any) => { this.newDatasetSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    openEditDataset() {
        const ds = this.selectedDataset;
        if (!ds) return;
        this.editDataset.set({
            id: ds.id, code: ds.code, name: ds.name,
            category_id: ds.category_id ?? null, chartYn: !!ds.chartYn, sort_order: ds.sort_order ?? 0,
        });
        this.editDatasetVisible.set(true);
    }

    saveEditDataset() {
        const { id, ...body } = this.editDataset();
        this.editSaving.set(true);
        this.svc.updateDataset(id, body).subscribe({
            next: () => {
                this.editSaving.set(false);
                this.editDatasetVisible.set(false);
                const ds = this.datasets().find(d => d.id === id);
                if (ds) Object.assign(ds, body);
                this.updateAdminMenu();
            },
            error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    // ── New/edit reports ───────────────────────────────────────────────────────

    openNewReport() {
        if (!this.selectedDataset) return;
        this.editReportIsNew.set(true);
        this.reportColumns   = [];
        this.editReport.set({
            id: null, name: '', timebase: 'dag',
            input_station: false, input_neerslagstation: false,
            input_jaar: false, input_maand: false, input_week: false,
            input_dag: false, input_seizoen: false, input_decade: false,
            fieldName_station: null, fieldName_neerslagstation: null, fieldName_jaar: null,
            fieldName_maand: null, fieldName_week: null, fieldName_dag: null,
            fieldName_seizoen: null, fieldName_decade: null,
            sort_order: 0,
        });
        this.editReportVisible.set(true);
    }

    openEditReport() {
        const r = this.selectedReport;
        if (!r) return;
        this.editReportIsNew.set(false);
        this.editReport.set({
            id: r.id, name: r.name, timebase: r.timebase,
            input_station:         !!r.input_station,
            input_neerslagstation: !!r.input_neerslagstation,
            input_jaar:            !!r.input_jaar,
            input_maand:           !!r.input_maand,
            input_week:            !!r.input_week,
            input_dag:             !!r.input_dag,
            input_seizoen:         !!r.input_seizoen,
            input_decade:          !!r.input_decade,
            fieldName_station:         r.fieldName_station         || null,
            fieldName_neerslagstation: r.fieldName_neerslagstation || null,
            fieldName_jaar:            r.fieldName_jaar            || null,
            fieldName_maand:           r.fieldName_maand           || null,
            fieldName_week:            r.fieldName_week            || null,
            fieldName_dag:             r.fieldName_dag             || null,
            fieldName_seizoen:         r.fieldName_seizoen         || null,
            fieldName_decade:          r.fieldName_decade          || null,
            sort_order:            r.sort_order ?? 0,
        });
        this.reportColumns = [];
        this.loadReportColumns();
        this.editReportVisible.set(true);
    }

    loadReportColumns() {
        if (!this.editReport().id) return;
        this.svc.getReportColumns(this.editReport().id).subscribe({
            next: (res: any) => { this.reportColumns = res.columns || []; },
            error: () => { this.reportColumns = []; }
        });
    }

    onEditReportFieldNameChange(type: string) {
        if (!this.editReport()['fieldName_' + type]) {
            this.editReport()['input_' + type] = false;
        }
    }

    saveEditReport() {
        this.editSaving.set(true);
        if (this.editReportIsNew()) {
            const body = { ...this.editReport(), dataset_id: this.selectedDataset?.id };
            delete body.id;
            this.svc.createReport(body).subscribe({
                next: () => {
                    this.editReportIsNew.set(false);
                    this.editReportVisible.set(false);
                    this.editSaving.set(false);
                    const prevTb = body.timebase;
                    this.svc.getDatasets().subscribe(data => {
                        this.datasets.set(data);
                        this.selectedTimebase.set(prevTb);
                        this.execute();
                    });
                },
                error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
            });
        } else {
            const { id, ...body } = this.editReport();
            this.svc.updateReport(id, body).subscribe({
                next: () => {
                    this.editSaving.set(false);
                    this.editReportVisible.set(false);
                    const ds = this.datasets().find(d => d.id === this.selectedDatasetId());
                    if (ds) {
                        const tb = ds.timebases.find((r: any) => r.id === id);
                        if (tb) { Object.assign(tb, body); this.selectedTimebase.set(body.timebase); }
                    }
                    // re-apply filters since fieldName_* may have changed
                    this.resetData();
                    this.buildMandatoryFilterOptions();
                    if (this.canExecute) this.execute();
                },
                error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
            });
        }
    }

    // ── Edit query / chart configs ─────────────────────────────────────────────

    openEditQuery() {
        const r = this.selectedReport;
        if (!r) return;
        this.editQueryVisible.set(true);
        this.editQueryText.set('');
        this.svc.getReport(r.id).subscribe({
            next:  (full: any) => { this.editQueryText.set(full.query ?? ''); },
            error: (err: any)  => { this.errorMessage.set(err.error?.error || err.message); this.editQueryVisible.set(false); }
        });
    }

    saveEditQuery() {
        const r = this.selectedReport;
        if (!r) return;
        this.editSaving.set(true);
        this.svc.updateReport(r.id, { query: this.editQueryText() }).subscribe({
            next: () => { this.editSaving.set(false); this.editQueryVisible.set(false); r.query = this.editQueryText(); },
            error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    openEditChartjs() {
        const r = this.selectedReport;
        if (!r) return;
        this.editChartjsText.set(r.chartjs_config || this.selectedDataset?.chartjs_config || '');
        this.editChartjsVisible.set(true);
    }

    saveEditChartjs() {
        const r = this.selectedReport;
        if (!r) return;
        this.editSaving.set(true);
        this.svc.updateReport(r.id, { chartjs_config: this.editChartjsText() || null }).subscribe({
            next: () => {
                this.editSaving.set(false);
                this.editChartjsVisible.set(false);
                r.chartjs_config = this.editChartjsText() || null;
                this.chartjsConfig.set(this.editChartjsText() || null);
            },
            error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    openEditDatasetChartjs() {
        const ds = this.selectedDataset;
        if (!ds) return;
        this.editDatasetChartjsText.set(ds.chartjs_config || '');
        this.editDatasetChartjsVisible.set(true);
    }

    saveEditDatasetChartjs() {
        const ds = this.selectedDataset;
        if (!ds) return;
        this.editSaving.set(true);
        this.svc.updateDataset(ds.id, { chartjs_config: this.editDatasetChartjsText() || null }).subscribe({
            next: () => {
                this.editSaving.set(false);
                this.editDatasetChartjsVisible.set(false);
                ds.chartjs_config = this.editDatasetChartjsText() || null;
                this.refreshChartConfig();
            },
            error: (err: any) => { this.editSaving.set(false); this.errorMessage.set(err.error?.error || err.message || 'Er is een fout opgetreden'); }
        });
    }

    // ── Config save / load ─────────────────────────────────────────────────────

    saveConfig() {
        const ds = this.selectedDataset;
        if (!ds) return;
        this.svc.exportDataset(ds.id).subscribe({
            next: (config: any) => {
                const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
                const url  = URL.createObjectURL(blob);
                const a    = document.createElement('a');
                a.href = url; a.download = `knmi-${ds.name.toLowerCase().replace(/\s+/g, '-')}-config.json`;
                a.click();
                URL.revokeObjectURL(url);
            },
            error: (err: any) => { this.errorMessage.set(err.error?.error || err.message); }
        });
    }

    onConfigFileSelected(event: Event) {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try   { this.applyConfig(JSON.parse(e.target?.result as string)); }
            catch { this.errorMessage.set('Ongeldig JSON bestand'); }
        };
        reader.readAsText(file);
        (event.target as HTMLInputElement).value = '';
    }

    private applyConfig(config: any) {
        if (!config?.dataset || !config?.reports) { this.errorMessage.set('Ongeldig config formaat'); return; }
        const configDataset = config.dataset;
        const configReports = config.reports as any[];

        const buildDsBody = (categoryId: number | null) => {
            const dsBody: any = {};
            for (const key of ['code','name','chartYn','anychart_config','chartjs_config','sort_order']) {
                if (key in configDataset) dsBody[key] = configDataset[key];
            }
            dsBody.category_id = categoryId;
            return dsBody;
        };

        const applyReports = (datasetId: number, timebases: any[]) => {
            const ops: Observable<any>[] = [];
            for (const r of configReports) {
                const tb = timebases.find((t: any) => t.timebase === r.timebase);
                if (tb) ops.push(this.svc.updateReport(tb.id, r));
                else    ops.push(this.svc.createReport({ ...r, dataset_id: datasetId }));
            }
            const errMsg = (err: any) => err.error?.error || err.message || 'Er is een fout opgetreden';
            const reload = () => {
                const prevId = this.selectedDatasetId();
                const prevTb = this.selectedTimebase();
                this.svc.getDatasets().subscribe({
                    next: data => {
                        this.datasets.set(data);
                        this.selectedDatasetId.set(prevId);
                        this.selectedTimebase.set(prevTb);
                        const freshDs = this.datasets().find((d: any) => d.id === prevId);
                        const freshRp = freshDs?.timebases?.find((r: any) => r.timebase === prevTb);
                        this.chartjsConfig.set(freshRp?.chartjs_config  || freshDs?.chartjs_config  || null);
                        this.errorMessage.set(null);
                        this.importStatus.set('Config geladen ✓');
                        setTimeout(() => { this.importStatus.set(null); }, 3000);
                        if (this.canExecute) this.execute();
                    },
                    error: (err: any) => { this.importStatus.set(null); this.errorMessage.set(errMsg(err)); }
                });
            };
            if (ops.length) forkJoin(ops).subscribe({ next: reload, error: (err: any) => { this.importStatus.set(null); this.errorMessage.set(errMsg(err)); } });
            else reload();
        };

        const topErrMsg = (err: any) => err.error?.error || err.message || 'Er is een fout opgetreden';
        this.importStatus.set('Bezig met importeren...');

        const proceed = (categoryId: number | null) => {
            const dsBody  = buildDsBody(categoryId);
            const existing = this.datasets().find(d => d.code && d.code === configDataset.code);
            if (existing) {
                this.svc.updateDataset(existing.id, dsBody).subscribe({
                    next:  () => applyReports(existing.id, existing.timebases ?? []),
                    error: (err: any) => { this.importStatus.set(null); this.errorMessage.set(topErrMsg(err)); }
                });
            } else {
                this.svc.createDataset(dsBody).subscribe({
                    next:  (res: any) => applyReports(res.id, []),
                    error: (err: any) => { this.importStatus.set(null); this.errorMessage.set(topErrMsg(err)); }
                });
            }
        };

        const catCode = configDataset.category_code;
        if (catCode) {
            const existingCat = this.categories().find((c: any) => c.code === catCode);
            if (existingCat) {
                proceed(existingCat.id);
            } else {
                this.svc.createCategory({ code: catCode, name: configDataset.category_name || catCode, sort_order: 0 }).subscribe({
                    next: (res: any) => {
                        this.svc.getCategories().subscribe(data => { this.categories.set(data); });
                        proceed(res.id);
                    },
                    error: (err: any) => { this.importStatus.set(null); this.errorMessage.set(topErrMsg(err)); }
                });
            }
        } else {
            proceed(configDataset.category_id ?? null);
        }
    }

    // ── Export ─────────────────────────────────────────────────────────────────

    exportExcel() {
        const rows = this.filteredRows();
        if (!rows.length) return;
        this.excelExportService.generateExcel(rows, this.selectedDataset?.name || 'knmidata');
    }

    // ── Setup dialog ──────────────────────────────────────────────────────────

    readonly setupVisible = signal(false);
    readonly setupModel = signal<any>({});

    openSetup() {
        const stored = this.localStorage.getData(SETTINGS_KEY);
        const saved  = stored ? JSON.parse(stored) : {};
        this.setupModel.set({
            datasetCode:     saved.datasetCode     ?? null,
            timebase:        saved.timebase        ?? null,
            outputMode:      saved.outputMode === 'anychart' ? 'chartjs' : saved.outputMode ?? null,
            station:         saved.station         ?? null,
            neerslagstation: saved.neerslagstation ?? null,
        });
        this.setupVisible.set(true);
    }

    get setupDatasetTimebases(): { value: string; label: string }[] {
        const ds = this.datasets().find((d: any) => d.code === this.setupModel()?.datasetCode);
        if (!ds?.timebases?.length) return this.timebaseOptions;
        return ds.timebases.map((t: any) => ({ value: t.timebase, label: this.timebaseLabels[t.timebase] || t.timebase }));
    }

    saveSetup() {
        this.localStorage.saveData(SETTINGS_KEY, JSON.stringify(this.setupModel()));
        if (this.setupModel().outputMode) this.outputMode.set(this.setupModel().outputMode);
        this.setupVisible.set(false);
    }

    private applyStoredDefaults() {
        this.resetFilterValues();
        let datasetCode: string | null = null;
        let timebase: string | null = null;
        let outputMode: string | null = null;
        const stored = this.localStorage.getData(SETTINGS_KEY);
        if (stored) {
            try {
                ({ datasetCode, timebase, outputMode } = JSON.parse(stored));
            } catch { /* ignore */ }
        }
        if (outputMode) this.outputMode.set(outputMode === 'table' ? 'table' : 'chartjs');
        const resolvedDs = datasetCode ? this.datasets().find((d: any) => d.code === datasetCode) : null;
        const targetId = resolvedDs?.id ?? this.datasets()[0]?.id ?? null;
        if (targetId) {
            this.selectedDatasetId.set(targetId);
            if (timebase) this.selectedTimebase.set(timebase);
            this.onDatasetChange();
            setTimeout(() => {
                if (this.selectedReport && !this.loading()) this.execute();
            }, 0);
        }
    }

    // ── Layout ─────────────────────────────────────────────────────────────────

    private removeLayoutResponsive() {
        this.style = document.createElement('style');
        this.style.innerHTML = `.layout-content { width: 100%; } .layout-topbar { width: 100%; }`;
        document.head.appendChild(this.style);
    }

    ngOnDestroy() {
        document.head.removeChild(this.style);
    }
}
