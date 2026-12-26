import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DashboardService } from '../../dashboard/dashboard.service';
import { PositionService } from '../position.service';
import { AppSelect, SelectOption } from '../../../shared/components/select/select';
import { PositionPanel, PositionPanelState } from '../position-panel/position-panel';

@Component({
  selector: 'app-position-list',
  imports: [NgTemplateOutlet, RouterLink, PositionPanel, AppSelect],
  templateUrl: './position-list.html',
  styleUrl: './position-list.scss',
})
export class PositionList {
  readonly svc = inject(PositionService);
  readonly store = inject(DashboardService);

  readonly armed = signal('');

  /** Open offcanvas request (null = closed). */
  readonly panel = signal<PositionPanelState | null>(null);
  /** One-item list so every new request builds a fresh panel (`track` by identity). */
  readonly panels = computed(() => (this.panel() ? [this.panel()!] : []));

  open(state: PositionPanelState) { this.panel.set(state); }
  closePanel() { this.panel.set(null); }

  readonly region = computed(() => this.svc.activeRegion());
  readonly info = computed(() => this.svc.region(this.region()));
  readonly progress = computed(() => this.svc.progress(this.region()));
  readonly tree = computed(() => this.svc.tree(this.region()));
  readonly unlinked = computed(() => this.svc.staffOf(this.region()).filter(s => !s.parent));
  readonly stats = computed(() => {
    const r = this.region();
    return [
      { label: 'RM', key: 'rm' as const, tone: 'blue', icon: 'M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z' },
      { label: 'AM', key: 'am' as const, tone: 'purple', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
      { label: 'TSE / PTSE', key: 'rep' as const, tone: 'teal', icon: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
      { label: 'HQs', key: 'hqs' as const, tone: 'green', icon: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
    ].map(s => ({ label: s.label, tone: s.tone, icon: s.icon, value: this.svc.count(r, s.key), limit: this.svc.limit(r, s.key) }))
      .filter(s => s.value > 0 || s.limit !== 0);
  });

  readonly pinIcon = 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
  readonly regionOptions = computed<SelectOption[]>(() => this.svc.regions().map(r => {
    const done = this.svc.progress(r.id).done;
    return { value: r.id, label: this.regionLabel(r.id), sub: done ? 'Positions complete' : 'Positions pending', tone: done ? 'green' : 'amber' };
  }));

  regionLabel(id: string) {
    const r = this.svc.region(id);
    return `${this.svc.geoName(this.svc.region(r?.up ?? '')?.up)} › ${this.svc.geoName(r?.up)} › ${r?.name}`;
  }

  remove(id: string) {
    if (this.armed() !== id) { this.armed.set(id); return; }
    this.armed.set('');
    this.svc.remove(id);
  }

  removeLabel(id: string) {
    if (this.armed() !== id) return 'Remove';
    const n = this.svc.descendants(id);
    return n ? `Confirm (+${n} below)` : 'Confirm remove';
  }
}
