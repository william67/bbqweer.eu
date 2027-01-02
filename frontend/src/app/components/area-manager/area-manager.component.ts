import { Component, OnChanges, OnDestroy, SimpleChanges, inject, input, output, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { AuthService } from 'src/app/services/auth.service';
import { MessageServiceWrapper } from 'src/app/services/message.service';
import { Area, AreaPoint, AreaCrudService } from 'src/app/services/area.types';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { DialogComponent } from '../../ui/dialog.component';
import { MatFormField, MatPrefix, MatInput } from '@angular/material/input';
import { SimpleTableComponent } from '../../ui/simple-table.component';
import { FormsModule } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { DatePipe } from '@angular/common';

// Matches backend/tasks/file-area-incidents.js's own recompute cadence — only relevant
// when showIncidentCount is on (Filemeldingen), skipped otherwise (e.g. Bliksem).
const AREAS_LIST_REFRESH_MS = 15 * 1000;

// Draws/edits/lists area polygons on a host-provided Leaflet map, against a host-provided
// CRUD service. Shared between the Filemeldingen (FileAreasService / file_areas table) and
// Bliksem (StrikeAreasService / strike_areas table) pages — each page manages its own,
// separate set of areas. Host owns the map instance and any page-specific overlays (e.g.
// TomTom incidents); this component owns everything about the area polygons themselves.
@Component({
    selector: 'app-area-manager',
    templateUrl: './area-manager.component.html',
    styleUrls: ['./area-manager.component.css'],
    imports: [MatButton, MatIcon, DialogComponent, MatFormField, MatPrefix, MatInput, SimpleTableComponent, FormsModule, MatCheckbox, DatePipe]
})
export class AreaManagerComponent implements OnChanges, OnDestroy {
    authService = inject(AuthService);
    private messageServiceWrapper = inject(MessageServiceWrapper);


    readonly map = input<L.Map | null>();
    readonly areasService = input.required<AreaCrudService>();
    readonly showIncidentCount = input(false);
    readonly incidentCountLabel = input('Filemeldingen');
    readonly incidentClick = output<Area>();

    private areasLayerGroup: L.LayerGroup = L.layerGroup();
    private loadedAreas = new Map<number, L.Polygon>();
    private loadedAreaData = new Map<number, Area>();
    private svgRenderer = L.svg({ padding: 5 });
    private mapInitialized = false;

    readonly allAreas = signal<Area[]>([]);
    readonly areasListDialogVisible = signal(false);
    private readonly areaFilter = signal('');
    readonly loadingAreas = signal(false);
    private areasListRefreshTimer: any;
    private areaClickMenuRefreshTimer: any;

    readonly selectedArea = signal<Area | null>(null);
    readonly areaClickMenuVisible = signal(false);
    readonly editAreaDialogVisible = signal(false);
    readonly editAreaName = signal('');
    readonly editAreaDescription = signal('');
    readonly editAreaColor = signal('#3388ff');
    readonly editAreaNotifyEnabled = signal(true);
    readonly savingEditArea = signal(false);

    readonly areaEditMode = signal(false);
    readonly areaEditIsNew = signal(true);
    readonly areaEditPoints = signal<L.LatLng[]>([]);
    private areaEditAreaId: number | null = null;
    private areaEditHandles: L.Marker[] = [];
    private areaEditMidHandles: L.Marker[] = [];
    private areaEditPreviewPolygon: L.Polygon | null = null;

    readonly areaDialogVisible = signal(false);
    readonly newAreaName = signal('');
    readonly newAreaDescription = signal('');
    readonly newAreaColor = signal('#3388ff');
    readonly savingArea = signal(false);

    private authSub: Subscription;
    private mapClickHandler = (e: L.LeafletMouseEvent) => {
        if (this.areaEditMode()) this.addAreaEditPoint(e.latlng);
    };

    constructor() {
        this.authSub = this.authService.authChanged$.subscribe(() => this.onAuthChanged());
    }

    ngOnChanges(changes: SimpleChanges) {
        const map = this.map();
        if (changes['map'] && map && !this.mapInitialized) {
            this.mapInitialized = true;
            this.areasLayerGroup.addTo(map);
            map.on('click', this.mapClickHandler);
            if (this.authService.isLoggedIn()) this.loadAreas();
        }
    }

    private onAuthChanged() {
        if (this.authService.isLoggedIn()) {
            if (this.mapInitialized) this.loadAreas();
        } else {
            this.loadedAreas.forEach(polygon => polygon.remove());
            this.loadedAreas.clear();
            this.loadedAreaData.clear();
            this.allAreas.set([]);
            this.areasListDialogVisible.set(false);
            clearInterval(this.areasListRefreshTimer);
            this.areaClickMenuVisible.set(false);
            clearInterval(this.areaClickMenuRefreshTimer);
            if (this.areaEditMode()) this.cancelAreaEdit();
        }
    }

    private loadAreas() {
        this.loadingAreas.set(true);
        this.areasService().getAreas().subscribe({
            next: (areas: Area[]) => {
                this.loadingAreas.set(false);
                this.loadedAreas.forEach(polygon => polygon.remove());
                this.loadedAreas.clear();
                this.loadedAreaData.clear();

                areas.forEach(area => {
                    const polygon = this.createAreaPolygon(area);
                    polygon.addTo(this.areasLayerGroup);
                    this.loadedAreas.set(area.id!, polygon);
                    this.loadedAreaData.set(area.id!, area);
                });
                this.allAreas.set(areas);
            },
            error: (err) => {
                this.loadingAreas.set(false);
                console.error('[AREA-MANAGER] load error:', err);
            }
        });
    }

    // ── Area polygon factory ──────────────────────────────────────────────────

    private createAreaPolygon(area: Area): L.Polygon {
        const latlngs = area.points.map(p => [p.lat, p.lng] as L.LatLngTuple);
        const polygon = L.polygon(latlngs, {
            color: area.color,
            fillColor: area.color,
            fillOpacity: 0.2,
            weight: 2,
            renderer: this.svgRenderer
        }).bindTooltip(area.name, { permanent: false, direction: 'center' });
        polygon.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            this.onAreaClick(area.id!);
        });
        return polygon;
    }

    // ── Unified area edit mode (draw + reshape) ───────────────────────────────

    startDrawMode() {
        this.areaEditIsNew.set(true);
        this.areaEditAreaId = null;
        this.areaEditPoints.set([]);
        this.areaEditMode.set(true);
        this.map()?.getContainer().classList.add('draw-cursor');
    }

    onAreaReshape() {
        this.areaClickMenuVisible.set(false);
        clearInterval(this.areaClickMenuRefreshTimer);
        const area = this.selectedArea()!;
        this.areaEditIsNew.set(false);
        this.areaEditAreaId = area.id!;
        this.areaEditPoints.set(area.points.map(p => L.latLng(p.lat, p.lng)));
        this.areaEditMode.set(true);
        this.map()?.getContainer().classList.add('draw-cursor');

        this.loadedAreas.get(area.id!)?.setStyle({ opacity: 0, fillOpacity: 0 });

        this.updateAreaEditPreview();
        this.rebuildAllHandles();
    }

    addAreaEditPoint(latlng: L.LatLng) {
        const i = this.areaEditPoints().length;
        this.areaEditPoints.update(points => [...points, latlng]);
        const icon = L.divIcon({ className: 'reshape-handle', iconSize: [12, 12], iconAnchor: [6, 6] });
        this.createAreaEditHandle(latlng, i, icon);
        this.updateAreaEditPreview();
        this.rebuildMidpointHandles();
    }

    private createAreaEditHandle(latlng: L.LatLng, index: number, icon: L.DivIcon) {
        const handle = L.marker(latlng, { draggable: true, icon }).addTo(this.map()!);
        const ref = { index };
        handle.on('drag', () => {
            this.areaEditPoints()[ref.index] = handle.getLatLng();
            this.updateAreaEditPreview();
        });
        handle.on('dragend', () => this.rebuildMidpointHandles());
        handle.on('contextmenu', (e) => {
            L.DomEvent.stopPropagation(e);
            if (this.areaEditPoints().length <= 3) return;
            this.areaEditPoints.update(points => points.filter((_, i) => i !== ref.index));
            this.rebuildAllHandles();
            this.updateAreaEditPreview();
        });
        this.areaEditHandles.push(handle);
    }

    private rebuildAllHandles() {
        this.areaEditHandles.forEach(h => h.remove());
        this.areaEditHandles = [];
        this.areaEditMidHandles.forEach(h => h.remove());
        this.areaEditMidHandles = [];

        const icon = L.divIcon({ className: 'reshape-handle', iconSize: [12, 12], iconAnchor: [6, 6] });
        this.areaEditPoints().forEach((p, i) => this.createAreaEditHandle(p, i, icon));
        this.rebuildMidpointHandles();
    }

    private rebuildMidpointHandles() {
        this.areaEditMidHandles.forEach(h => h.remove());
        this.areaEditMidHandles = [];

        const n = this.areaEditPoints().length;
        if (n < 2) return;

        const icon = L.divIcon({ className: 'midpoint-handle', iconSize: [8, 8], iconAnchor: [4, 4] });
        for (let i = 0; i < n; i++) {
            const p1 = this.areaEditPoints()[i];
            const p2 = this.areaEditPoints()[(i + 1) % n];
            const mid = L.latLng((p1.lat + p2.lat) / 2, (p1.lng + p2.lng) / 2);
            this.createMidpointHandle(mid, i, icon);
        }
    }

    private createMidpointHandle(latlng: L.LatLng, insertAfterIndex: number, icon: L.DivIcon) {
        const handle = L.marker(latlng, { draggable: true, icon }).addTo(this.map()!);
        let insertedIndex = -1;

        handle.on('dragstart', () => {
            insertedIndex = insertAfterIndex + 1;
            this.areaEditPoints.update(points => [...points.slice(0, insertedIndex), handle.getLatLng(), ...points.slice(insertedIndex)]);
            this.updateAreaEditPreview();
        });
        handle.on('drag', () => {
            if (insertedIndex !== -1) {
                this.areaEditPoints()[insertedIndex] = handle.getLatLng();
                this.updateAreaEditPreview();
            }
        });
        handle.on('dragend', () => this.rebuildAllHandles());

        this.areaEditMidHandles.push(handle);
    }

    private updateAreaEditPreview() {
        const color = '#' + (this.areaEditIsNew()
            ? this.newAreaColor()
            : (this.loadedAreaData.get(this.areaEditAreaId!)?.color ?? '#3388ff').replace('#', ''));

        if (this.areaEditPreviewPolygon) {
            this.areaEditPreviewPolygon.setLatLngs(this.areaEditPoints());
        } else if (this.areaEditPoints().length >= 2) {
            this.areaEditPreviewPolygon = L.polygon(this.areaEditPoints(), {
                color, fillColor: color, fillOpacity: 0.2, weight: 2, dashArray: '6, 6'
            }).addTo(this.map()!);
        }
    }

    undoLastAreaEditPoint() {
        if (this.areaEditPoints().length === 0) return;
        this.areaEditPoints.update(points => points.slice(0, -1));
        const handle = this.areaEditHandles.pop();
        handle?.remove();
        if (this.areaEditPreviewPolygon) {
            if (this.areaEditPoints().length < 2) {
                this.areaEditPreviewPolygon.remove();
                this.areaEditPreviewPolygon = null;
            } else {
                this.areaEditPreviewPolygon.setLatLngs(this.areaEditPoints());
            }
        }
        this.rebuildMidpointHandles();
    }

    finishAreaEdit() {
        if (this.areaEditIsNew()) {
            this.newAreaName.set('');
            this.newAreaDescription.set('');
            this.areaDialogVisible.set(true);
        } else {
            this.saveReshape();
        }
    }

    cancelAreaEdit() {
        if (!this.areaEditIsNew() && this.areaEditAreaId !== null) {
            const polygon = this.loadedAreas.get(this.areaEditAreaId);
            const area = this.loadedAreaData.get(this.areaEditAreaId);
            if (polygon && area) {
                polygon.setStyle({ opacity: 1, color: area.color, fillColor: area.color, fillOpacity: 0.2 });
            }
        }
        this.clearAreaEditMode();
    }

    private saveReshape() {
        const points: AreaPoint[] = this.areaEditPoints().map(p => ({ lat: p.lat, lng: p.lng }));
        this.areasService().updateAreaPoints(this.areaEditAreaId!, points).subscribe({
            next: (response) => {
                const updated: Area = response.updatedRecord;
                this.clearAreaEditMode();
                this.messageServiceWrapper.showMessage('success', 'Opgeslagen', 'Vorm van ' + updated.name + ' bijgewerkt');
                this.loadAreas();
            },
            error: (err) => this.messageServiceWrapper.showMessage('error', 'Opslaan mislukt', err.message ?? err)
        });
    }

    cancelAreaDialog() {
        this.areaDialogVisible.set(false);
    }

    saveArea() {
        if (!this.newAreaName()) return;
        this.savingArea.set(true);
        const area: Area = {
            name: this.newAreaName(),
            description: this.newAreaDescription() || null,
            color: this.newAreaColor(),
            points: this.areaEditPoints().map(p => ({ lat: p.lat, lng: p.lng }))
        };
        this.areasService().createArea(area).subscribe({
            next: (response) => {
                this.savingArea.set(false);
                this.areaDialogVisible.set(false);
                this.clearAreaEditMode();
                const saved: Area = response.insertedRecord;
                this.messageServiceWrapper.showMessage('success', 'Opgeslagen', 'Gebied ' + saved.name + ' opgeslagen');
                this.loadAreas();
            },
            error: (err) => {
                this.savingArea.set(false);
                this.messageServiceWrapper.showMessage('error', 'Opslaan mislukt', err.message ?? err);
            }
        });
    }

    private clearAreaEditMode() {
        this.areaEditHandles.forEach(h => h.remove());
        this.areaEditHandles = [];
        this.areaEditMidHandles.forEach(h => h.remove());
        this.areaEditMidHandles = [];
        if (this.areaEditPreviewPolygon) {
            this.areaEditPreviewPolygon.remove();
            this.areaEditPreviewPolygon = null;
        }
        this.areaEditMode.set(false);
        this.areaEditIsNew.set(true);
        this.areaEditAreaId = null;
        this.areaEditPoints.set([]);
        this.map()?.getContainer().classList.remove('draw-cursor');
    }

    // ── Area click menu ───────────────────────────────────────────────────────

    onAreaClick(id: number) {
        if (this.areaEditMode() || !this.authService.isLoggedIn()) return;
        this.selectedArea.set(this.loadedAreaData.get(id) ?? null);
        if (this.selectedArea()) {
            this.areaClickMenuVisible.set(true);
            if (this.showIncidentCount()) {
                this.refreshSelectedAreaCount(id);
                this.areaClickMenuRefreshTimer = setInterval(() => this.refreshSelectedAreaCount(id), AREAS_LIST_REFRESH_MS);
            }
        }
    }

    // Keeps the click-menu's count/timestamp live while the dialog is open — same
    // cadence and endpoint as refreshAreasList(), but only patches the one selected
    // area rather than the whole list.
    private refreshSelectedAreaCount(id: number) {
        this.areasService().getAreas().subscribe({
            next: (areas: Area[]) => {
                const match = areas.find(a => a.id === id);
                if (match && this.selectedArea()?.id === id) {
                    this.selectedArea.update(a => a && { ...a, incidentCount: match.incidentCount, lastCalculatedAt: match.lastCalculatedAt });
                }
            },
            error: (err) => console.error('[AREA-MANAGER] selected area refresh error:', err)
        });
    }

    onAreaMenuCancel() {
        this.areaClickMenuVisible.set(false);
        clearInterval(this.areaClickMenuRefreshTimer);
    }

    onAreaEdit() {
        this.areaClickMenuVisible.set(false);
        clearInterval(this.areaClickMenuRefreshTimer);
        this.editAreaName.set(this.selectedArea()!.name);
        this.editAreaDescription.set(this.selectedArea()!.description ?? '');
        this.editAreaColor.set(this.selectedArea()!.color ?? '#3388ff');
        this.editAreaNotifyEnabled.set(this.selectedArea()!.notifyEnabled !== false && this.selectedArea()!.notifyEnabled !== 0);
        this.editAreaDialogVisible.set(true);
    }

    saveAreaEdit() {
        if (!this.editAreaName()) return;
        this.savingEditArea.set(true);
        this.areasService().updateArea(this.selectedArea()!.id!, {
            name: this.editAreaName(),
            description: this.editAreaDescription() || null,
            color: this.editAreaColor(),
            notifyEnabled: this.editAreaNotifyEnabled()
        }).subscribe({
            next: () => {
                this.savingEditArea.set(false);
                this.editAreaDialogVisible.set(false);
                this.messageServiceWrapper.showMessage('success', 'Opgeslagen', 'Gebied bijgewerkt');
                this.loadAreas();
            },
            error: (err) => {
                this.savingEditArea.set(false);
                this.messageServiceWrapper.showMessage('error', 'Opslaan mislukt', err.message ?? err);
            }
        });
    }

    onAreaDelete() {
        this.areaClickMenuVisible.set(false);
        clearInterval(this.areaClickMenuRefreshTimer);
        this.areasService().deleteArea(this.selectedArea()!.id!).subscribe({
            next: () => {
                this.selectedArea.set(null);
                this.messageServiceWrapper.showMessage('success', 'Verwijderd', 'Gebied verwijderd');
                this.loadAreas();
            },
            error: (err) => this.messageServiceWrapper.showMessage('error', 'Verwijderen mislukt', err.message ?? err)
        });
    }

    // ── List dialog ────────────────────────────────────────────────────────────

    showAreasListDialog() {
        this.areasListDialogVisible.set(!this.areasListDialogVisible());
        if (this.areasListDialogVisible()) {
            this.refreshAreasList();
            if (this.showIncidentCount()) {
                this.areasListRefreshTimer = setInterval(() => this.refreshAreasList(), AREAS_LIST_REFRESH_MS);
            }
        } else {
            clearInterval(this.areasListRefreshTimer);
        }
    }

    // Lightweight refresh for the list dialog's incidentCount column only — does not
    // touch the map's polygon layers, so no flash on the map while polling.
    private refreshAreasList() {
        this.areasService().getAreas().subscribe({
            next: (areas: Area[]) => { this.allAreas.set(areas); },
            error: (err) => console.error('[AREA-MANAGER] list refresh error:', err)
        });
    }

    onAreaListRowClick(area: Area) {
        const polygon = this.loadedAreas.get(area.id!);
        if (polygon) {
            this.map()?.fitBounds(polygon.getBounds(), { padding: [40, 40] });
        }
    }

    onGlobalFilter(event: Event) {
        this.areaFilter.set((event.target as HTMLInputElement).value.trim().toLowerCase());
    }

    // The areas of which the name or the description contains the search text
    get filteredAreas() {
        const text = this.areaFilter();
        return text ? this.allAreas().filter(a => `${a.name} ${a.description ?? ''}`.toLowerCase().includes(text)) : this.allAreas();
    }

    ngOnDestroy(): void {
        this.clearAreaEditMode();
        clearInterval(this.areasListRefreshTimer);
        clearInterval(this.areaClickMenuRefreshTimer);
        this.authSub?.unsubscribe();
        const map = this.map();
        if (map && this.mapInitialized) {
            map.off('click', this.mapClickHandler);
        }
        this.loadedAreas.forEach(p => p.remove());
        this.areasLayerGroup.remove();
    }
}
