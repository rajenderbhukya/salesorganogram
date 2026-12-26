import { Injectable, computed, inject } from '@angular/core';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';
import { DashboardService, GeoItem, LevelKey, PositionItem, hasRmLevel, kindOf, nextCodes, uid } from '../dashboard/dashboard.service';
import { levelName, zoneManagerLabel } from '../Org hierarchy/org-hierarchy';

export const DESIGNATIONS = ['PTSE', 'TSE', 'TTSE', 'TM', 'PTM'];

export interface PositionDraft {
  id?: string; region: string; level: string; code: string; parent: string;
  title: string; sub: string; senior: boolean; phq: string;
  /** RM / AM: ids of the PTSE positions ticked for this manager */
  links: string[];
  /** Sr. only: has RMs / AMs under it, and which existing ones are ticked */
  team?: boolean; subs?: string[]; regions?: string[];
}

export interface HqNode { hq: GeoItem; primary: boolean; direct: boolean; staff: PositionItem[]; }
/** one RM / AM position with its HQs and the managers reporting to it */
export interface MgrNode { p: PositionItem; hqs: HqNode[]; children: MgrNode[]; }

const rank = (p: PositionItem) => (p.level === 'RM' ? 0 : 2) + (p.senior ? 0 : 1);
const clean = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '_');

@Injectable({ providedIn: 'root' })
export class PositionService {
  private readonly store = inject(DashboardService);
  private readonly core = inject(CoreService);

  get data() { return this.store.data; }

  /** regions of the selected division */
  readonly regions = computed(() =>
    this.store.data().geo.filter(x => x.div === this.store.division() && x.type === 'region'));

  /** the selected region (falls back to the first one) */
  readonly activeRegion = computed(() => {
    const rs = this.regions();
    return rs.find(r => r.id === this.store.regionId())?.id ?? rs[0]?.id ?? '';
  });

  setRegion(id: string) { this.store.regionId.set(id); }

  region(id: string): GeoItem | undefined { return this.store.data().geo.find(x => x.id === id); }
  geoName(id: string | undefined): string { return this.store.data().geo.find(x => x.id === id)?.name ?? '—'; }
  position(id: string | null | undefined): PositionItem | undefined {
    return id ? this.store.data().pos.find(p => p.id === id) : undefined;
  }

  /** regions of the same state, e.g. AS-01 and AS-02 */
  stateRegions(regionId: string): GeoItem[] {
    const state = this.region(regionId)?.up;
    return this.store.data().geo.filter(g => g.type === 'region' && g.up === state);
  }

  /** Sr. RM positions an RM of this region may report to: same state, and looking after this region */
  seniorRms(regionId: string, exceptId?: string): PositionItem[] {
    const state = this.stateRegions(regionId).map(r => r.id);
    return this.store.data().pos.filter(p => p.level === 'RM' && p.senior && p.team !== false && p.id !== exceptId
      && state.includes(p.region) && (p.region === regionId || !p.regions || p.regions.includes(regionId)));
  }

  /** plain RMs / AMs of the given regions, that can sit under a Sr. one */
  juniors(level: string, regionIds: string[]): PositionItem[] {
    return this.store.data().pos.filter(p => p.level === level && !p.senior && regionIds.includes(p.region));
  }

  zoneManager(regionId: string): string { return zoneManagerLabel(this.store.data().geo, regionId); }

  /** "ZM name → SR. RM code → RM code" */
  chain(p: PositionItem): string {
    const boss = this.position(p.parent);
    const above = boss ? this.chain(boss) : this.zoneManager(p.region);
    return `${above} → ${levelName(p)} ${p.code}`;
  }

  hqsOf(regionId: string): GeoItem[] {
    return this.store.data().geo.filter(h => h.type === 'hq' && h.up === regionId);
  }

  /** PTSE positions of a region (they are created with the HQ) */
  staffOf(regionId: string): PositionItem[] {
    return this.store.data().pos.filter(p => p.region === regionId && !!p.hq)
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }

  progress(regionId: string) { return this.store.progress(this.store.data(), regionId); }

  count(regionId: string, k: LevelKey | 'hqs'): number {
    const db = this.store.data();
    return k === 'hqs'
      ? db.geo.filter(x => x.type === 'hq' && x.up === regionId).length
      : db.pos.filter(p => p.region === regionId && kindOf(p) === k).length;
  }

  limit(regionId: string, k: LevelKey | 'hqs'): number | null {
    const r = this.region(regionId);
    if (k === 'rep' || k === 'hqs') return null;
    return r?.[k] ?? null;
  }

  private full(regionId: string, k: LevelKey): boolean {
    const lim = this.limit(regionId, k);
    return lim != null && this.count(regionId, k) + 1 > lim;
  }

  /** whether the region's setup has this level at all */
  allows(regionId: string, k: LevelKey): boolean { return this.limit(regionId, k) !== 0; }

  /** true when the region has neither RM nor Sr. RM, so AMs report to the zone manager */
  noRmLevel(regionId: string): boolean { return !hasRmLevel(this.region(regionId)); }

  /** RM / Sr. RM positions of this region (and Sr. AM for a plain AM) that an AM may report to */
  amBosses(regionId: string, senior: boolean): PositionItem[] {
    return this.store.data().pos.filter(p => p.region === regionId
      && (p.level === 'RM' || (!senior && p.level === 'AM' && !!p.senior && p.team !== false)));
  }

  /** reporting tree of one region, whichever levels it has */
  tree(regionId: string): MgrNode[] {
    const db = this.store.data();
    const pos = db.pos.filter(p => p.region === regionId);
    const mgrs = pos.filter(p => p.level === 'RM' || p.level === 'AM')
      .sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code));
    const node = (p: PositionItem): MgrNode => {
      const mine = pos.filter(s => s.hq && s.parent === p.id);
      const ids = [...new Set([...(p.level === 'AM' && p.phq ? [p.phq] : []), ...mine.map(s => s.hq!)])];
      const hqs = ids.map(id => db.geo.find(g => g.id === id)).filter((g): g is GeoItem => !!g)
        .map(hq => ({ hq, primary: p.level === 'AM' && p.phq === hq.id, direct: p.level === 'RM', staff: mine.filter(s => s.hq === hq.id) }));
      return { p, hqs, children: mgrs.filter(c => c.parent === p.id).map(node) };
    };
    return mgrs.filter(p => !mgrs.some(m => m.id === p.parent)).map(node);
  }

  /** managers removed together with this one (PTSE positions are only unlinked) */
  private withBelow(id: string, pos: PositionItem[]): string[] {
    const ids = [id];
    if (pos.find(p => p.id === id)?.level === 'RM') {
      for (let i = 0; i < ids.length; i++) {
        pos.filter(p => p.level === 'AM' && p.parent === ids[i]).forEach(p => ids.push(p.id));
      }
    }
    return ids;
  }

  descendants(id: string): number { return this.withBelow(id, this.store.data().pos).length - 1; }

  unlink(id: string): void {
    this.store.commit(db => { const p = db.pos.find(x => x.id === id); if (p) p.parent = ''; });
    this.core.success('PTSE position unlinked');
  }

  nextCode(level: string, regionId: string): string {
    return nextCodes(this.store.data(), this.store.division(), level, regionId, 1)[0];
  }

  save(d: PositionDraft): FieldError | null {
    const div = this.store.division();
    const db = this.store.data();
    const old = this.position(d.id);
    const isRm = d.level === 'RM', isAm = d.level === 'AM', staff = !isRm && !isAm;
    if (staff && !old) return { field: 'form', message: 'PTSE positions are created from Geography > HQ' };

    const senior = !staff && d.senior;
    const k: LevelKey = isRm ? 'rm' : isAm ? 'am' : 'rep';
    const code = clean(d.code) || (old?.code ?? this.nextCode(senior ? `SR_${d.level}` : d.level, d.region));
    if (isRm && !d.title.trim()) return { field: 'title', message: 'Title is required' };
    if ((isRm || isAm) && !d.phq) return { field: 'phq', message: 'Select the primary HQ' };
    if (db.pos.some(x => x.id !== d.id && x.div === div && x.code === code)) return { field: 'code', message: `Position code ${code} already exists` };
    if (!staff && (!old || kindOf(old) !== k) && this.full(d.region, k)) {
      return { field: 'form', warn: true, message: 'Limit reached for this region. Change the size in Geography > Region.' };
    }

    const parent = isRm && senior ? '' : d.parent;
    if (isRm) {
      if (old?.senior && !senior && db.pos.some(p => p.level === 'RM' && p.parent === old.id)) {
        return { field: 'senior', message: 'Move the RMs reporting to this Sr. RM first' };
      }
      if (parent && !this.seniorRms(d.region, d.id).some(p => p.id === parent)) {
        return { field: 'parent', message: 'Select a Sr. RM of the same zone' };
      }
    }
    if (isAm) {
      if (old?.senior && !senior && db.pos.some(p => p.level === 'AM' && p.parent === old.id)) {
        return { field: 'senior', message: 'Move the AMs reporting to this Sr. AM first' };
      }
      const ok = parent ? this.amBosses(d.region, senior).some(p => p.id === parent && p.id !== d.id) : this.noRmLevel(d.region);
      if (!ok) return { field: 'parent', message: 'Select who this position reports to' };
    }

    if (staff && d.parent && !db.pos.some(p => p.id === d.parent && p.region === d.region && (p.level === 'AM' || p.level === 'RM'))) {
      return { field: 'form', message: 'Select an AM or RM of this region' };
    }

    this.store.commit(w => {
      const base = { level: d.level, code };
      const extra: Partial<PositionItem> = {};
      if (isRm) Object.assign(extra, { title: d.title.trim(), sub: d.sub.trim(), phq: d.phq, senior, parent });
      if (isAm) Object.assign(extra, { phq: d.phq, senior, parent });
      if (staff) extra.parent = d.parent;
      let saved = old ? w.pos.find(p => p.id === old.id) : undefined;
      if (saved) Object.assign(saved, base, extra);
      else {
        saved = { id: uid(), div, region: d.region, parent: d.parent, emp: '', name: '', charge: 'Regular', from: '', ...base, ...extra };
        w.pos.push(saved);
      }
      if (staff) return;
      const me = saved.id;
      saved.team = senior && !!d.team;
      saved.regions = isRm && saved.team ? d.regions : undefined;
      const subs = saved.team ? d.subs ?? [] : [];
      w.pos.filter(p => p.level === d.level && !p.senior && p.id !== me).forEach(p => {
        if (subs.includes(p.id)) p.parent = me;
        // released: an AM goes back to this AM's boss, an RM to the zone manager
        else if (p.parent === me) p.parent = isAm ? parent : '';
      });
      w.pos.filter(p => p.hq && p.region === d.region).forEach(p => {
        if (d.links.includes(p.id) && !p.parent) p.parent = me;
        else if (!d.links.includes(p.id) && p.parent === me) p.parent = '';
      });
    });
    this.core.success(`Position ${old ? 'updated' : 'created'}: ${code}`);
    return null;
  }

  remove(id: string): void {
    const p = this.position(id);
    this.store.commit(db => {
      const ids = this.withBelow(id, db.pos);
      db.pos = db.pos.filter(x => !ids.includes(x.id));
      db.pos.filter(x => x.hq && ids.includes(x.parent)).forEach(x => x.parent = '');
      db.pos.filter(x => x.level === 'AM' && x.parent === id).forEach(x => x.parent = p?.parent ?? '');
      db.pos.filter(x => x.level === 'RM' && ids.includes(x.parent)).forEach(x => x.parent = '');
    });
    this.core.success(`Position removed: ${p?.code ?? ''}`);
  }
}
