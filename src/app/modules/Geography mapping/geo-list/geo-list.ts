import { LowerCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CoreService } from '../../../core/services/core.services';
import { DashboardService, GeoItem } from '../../dashboard/dashboard.service';
import { SlideTabsDirective } from '../../../shared/directives/slide-tabs.directive';
import { GeoPanel, GeoPanelState } from '../geo-panel/geo-panel';
import { GEO_LABEL, GEO_PARENT, GEO_TYPES, GeoType, GeographyService, SizeKey } from '../geography.service';

@Component({
  selector: 'app-geo-list',
  imports: [LowerCasePipe, GeoPanel, SlideTabsDirective],
  templateUrl: './geo-list.html',
  styleUrl: './geo-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeoList {
  readonly svc = inject(GeographyService);
  readonly store = inject(DashboardService);
  private readonly route = inject(ActivatedRoute);
  private readonly core = inject(CoreService);

  readonly types = GEO_TYPES;
  readonly label = GEO_LABEL;
  readonly parentOf = GEO_PARENT;
  readonly sizes: { key: SizeKey; label: string }[] = [
    { key: 'rm', label: 'RM' }, { key: 'am', label: 'AM' }, { key: 'rep', label: 'TSE/PTSE' }, { key: 'hqs', label: 'HQ' },
  ];

  readonly tab = signal<GeoType>('zone');
  readonly q = signal('');
  readonly armed = signal('');

  /** Open offcanvas request (null = closed). */
  readonly panel = signal<GeoPanelState | null>(null);
  /** One-item list so a new request always builds a fresh panel (`track` by identity). */
  readonly panels = computed(() => (this.panel() ? [this.panel()!] : []));

  readonly counts = computed(() => Object.fromEntries(this.types.map(t => [t, this.svc.list(t).length])) as Record<GeoType, number>);

  readonly rows = computed(() => {
    const term = this.q().trim().toLowerCase();
    return this.svc.list(this.tab())
      .filter(x => !term || [x.code, x.name, x.sap, x.desc, this.svc.path(x)].join(' ').toLowerCase().includes(term))
      .map(x => ({
        g: x,
        path: this.svc.path(x),
        locked: this.svc.usage(x),
        sizes: x.type === 'region'
          ? this.sizes.map(s => ({ label: s.label, value: this.svc.count(x.id, s.key), limit: s.key === 'rep' || s.key === 'hqs' ? null
            : x[s.key] ?? null }))
            .filter(s => s.value > 0 || s.limit !== 0)
          : [],
      }));
  });

  constructor() {
    const t = this.route.snapshot.queryParamMap.get('type') as GeoType | null;
    if (t && this.types.includes(t)) this.tab.set(t);
  }

  setTab(t: GeoType) { this.tab.set(t); this.q.set(''); this.armed.set(''); }

  openAdd(type: GeoType = this.tab()) { this.panel.set({ type }); }
  openEdit(g: GeoItem) { this.panel.set({ type: g.type, id: g.id }); }
  closePanel() { this.panel.set(null); }

  /** After a save, jump to the tab of the record that was just saved. */
  onSaved(type: GeoType) { this.tab.set(type); this.q.set(''); }

  /** "Add a Zone first" inside the panel: show that tab and open a fresh add panel. */
  switchTo(type: GeoType) { this.tab.set(type); this.q.set(''); this.panel.set({ type }); }

  remove(id: string) {
    if (this.armed() !== id) { this.armed.set(id); return; }
    this.armed.set('');
    this.svc.remove(id);
  }

  resetData() {
    if (this.armed() !== 'reset') { this.armed.set('reset'); return; }
    this.armed.set('');
    this.store.reset();
    this.core.success('Sample data restored');
  }
}
