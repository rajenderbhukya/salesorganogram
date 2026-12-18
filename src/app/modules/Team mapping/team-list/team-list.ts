import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DashboardService, PositionItem } from '../../dashboard/dashboard.service';
import { PositionService } from '../../Position mapping/position.service';
import { TeamService } from '../team.service';
import { AppSelect, SelectOption } from '../../../shared/components/select/select';
import { TeamPanel, TeamPanelState } from '../team-panel/team-panel';

@Component({
  selector: 'app-team-list',
  imports: [RouterLink, NgTemplateOutlet, TeamPanel, AppSelect],
  templateUrl: './team-list.html',
  styleUrl: './team-list.scss',
})
export class TeamList {
  readonly pos = inject(PositionService);
  readonly team = inject(TeamService);
  readonly store = inject(DashboardService);

  readonly armed = signal('');

  /** Open offcanvas request (null = closed). */
  readonly panel = signal<TeamPanelState | null>(null);
  /** One-item list so every new request builds a fresh panel (`track` by identity). */
  readonly panels = computed(() => (this.panel() ? [this.panel()!] : []));

  open(positionId: string) { this.panel.set({ positionId }); }
  closePanel() { this.panel.set(null); }
  readonly region = computed(() => this.pos.activeRegion());
  readonly progress = computed(() => this.pos.progress(this.region()));
  readonly tree = computed(() => this.pos.tree(this.region()));
  readonly history = computed(() => this.team.history());

  readonly stats = computed(() => {
    const all = this.store.data().pos.filter(p => p.region === this.region());
    const filled = all.filter(p => p.emp).length;
    return {
      total: all.length, filled, vacant: all.length - filled,
      acting: all.filter(p => p.emp && p.charge !== 'Regular').length,
      pct: all.length ? Math.round((filled * 100) / all.length) : 0,
    };
  });

  readonly pinIcon = 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
  readonly regionOptions = computed<SelectOption[]>(() => this.pos.regions().map(r => {
    const state = this.regionState(r.id);
    return { value: r.id, label: this.regionPath(r.id), sub: state.text, tone: state.tone };
  }));

  private regionState(id: string): { text: string; tone: 'green' | 'amber' | 'blue' } {
    if (!this.pos.progress(id).done) return { text: 'Positions pending', tone: 'amber' };
    return this.store.data().pos.some(p => p.region === id && p.emp)
      ? { text: 'Team mapped', tone: 'blue' } : { text: 'Positions complete', tone: 'green' };
  }

  regionPath(id: string) {
    const r = this.pos.region(id);
    return `${this.pos.geoName(this.pos.region(r?.up ?? '')?.up)} › ${this.pos.geoName(r?.up)} › ${r?.name}`;
  }

  regionLabel(id: string) {
    const r = this.pos.region(id);
    const state = !this.pos.progress(id).done ? 'positions pending'
      : this.store.data().pos.some(p => p.region === id && p.emp) ? 'team mapped' : 'positions complete';
    return `${this.pos.geoName(this.pos.region(r?.up ?? '')?.up)} › ${this.pos.geoName(r?.up)} › ${r?.name} · ${state}`;
  }

  /** "Regular: AM_MUM_1" hint for a person on acting / additional charge */
  regularOf(p: PositionItem) {
    return p.emp && p.charge !== 'Regular' ? this.team.otherRegular(p.emp, p.id)?.code ?? '' : '';
  }

  vacate(id: string) {
    if (this.armed() !== id) { this.armed.set(id); return; }
    this.armed.set('');
    this.team.vacate(id);
  }
}
