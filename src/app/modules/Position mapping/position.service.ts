import { Injectable, computed, inject } from '@angular/core';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';
import { DashboardService, GeoItem, PositionItem, kind, repLimit, uid } from '../dashboard/dashboard.service';
import { levelName, zoneManagerLabel, zoneOf } from '../Org hierarchy/org-hierarchy';

export const DESIGNATIONS = ['PTSE', 'TSE', 'TTSE', 'TM', 'PTM'];

export interface PositionDraft {
  id?: string; region: string; level: string; code: string; parent: string;
  title: string; sub: string; senior: boolean; phq: string; hq: string; hqs: string[];
}

export interface HqNode { hq: GeoItem; primary: boolean; staff: PositionItem[]; }
export interface AmNode { am: PositionItem; hqs: HqNode[]; }
export interface RmNode { rm: PositionItem; ams: AmNode[]; direct: HqNode[]; }

const clean = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '_');

@Injectable({ providedIn: 'root' })
export class PositionService {
  private readonly store = inject(DashboardService);
  private readonly core = inject(CoreService);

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

  /** Sr. RM positions an RM of this region may report to (any region of the same zone) */
  seniorRms(regionId: string, exceptId?: string): PositionItem[] {
    const { geo, pos } = this.store.data();
    const zone = zoneOf(geo, regionId)?.id;
    return pos.filter(p => p.level === 'RM' && p.senior && p.id !== exceptId && zoneOf(geo, p.region)?.id === zone);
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

  /** HQs an AM may hold: everything except those set to report directly to the RM */
  amHqsOf(regionId: string): GeoItem[] {
    return this.hqsOf(regionId).filter(h => h.reportsTo !== 'RM');
  }

  /** AM that already owns this HQ (ignoring one AM, used when editing) */
  amOwning(hqId: string, exceptId?: string): PositionItem | undefined {
    return this.store.data().pos.find(p => p.level === 'AM' && p.id !== exceptId && p.hqs?.includes(hqId));
  }

  progress(regionId: string) { return this.store.progress(this.store.data(), regionId); }

  count(regionId: string, k: 'rm' | 'am' | 'rep' | 'hqs'): number {
    const db = this.store.data();
    return k === 'hqs'
      ? db.geo.filter(x => x.type === 'hq' && x.up === regionId).length
      : db.pos.filter(p => p.region === regionId && kind(p.level) === k).length;
  }

  limit(regionId: string, k: 'rm' | 'am' | 'rep' | 'hqs'): number | null {
    const r = this.region(regionId);
    if (k === 'rep') return r ? repLimit(this.store.data().geo, r) : null;
    return (r?.[k] as number | null | undefined) ?? null;
  }

  private full(regionId: string, k: 'rm' | 'am' | 'rep'): boolean {
    const lim = this.limit(regionId, k);
    return lim != null && this.count(regionId, k) + 1 > lim;
  }

  /** RM -> AM -> HQ -> staff tree of one region */
  tree(regionId: string): RmNode[] {
    const db = this.store.data();
    const pos = db.pos.filter(p => p.region === regionId);
    // each Sr. RM first, followed by the RMs of this region who report to it
    const rms = pos.filter(p => p.level === 'RM');
    const group = (p: PositionItem) => (rms.some(r => r.id === p.parent) ? p.parent : p.id);
    rms.sort((a, b) => group(a).localeCompare(group(b)) || Number(!!b.senior) - Number(!!a.senior));
    return rms.map(rm => ({
      rm,
      // HQs set to "RM" that no AM holds: their PTSE / TSE sits straight under the RM
      direct: this.hqsOf(regionId)
        .filter(hq => hq.reportsTo === 'RM' && !this.amOwning(hq.id)
          && !pos.some(p => p.hq === hq.id && p.parent !== rm.id))
        .map(hq => ({ hq, primary: false, staff: pos.filter(p => p.hq === hq.id) })),
      ams: pos.filter(a => a.parent === rm.id && a.level === 'AM').map(am => ({
        am,
        hqs: (am.hqs ?? []).map(id => db.geo.find(g => g.id === id)).filter((g): g is GeoItem => !!g).map(hq => ({
          hq, primary: am.phq === hq.id,
          // under the AM's HQ, whether it reports to the AM or directly to the RM
          staff: pos.filter(p => p.hq === hq.id && (p.parent === am.id || p.parent === rm.id)),
        })),
      })),
    }));
  }

  descendants(id: string): number {
    const pos = this.store.data().pos;
    return this.withBelow(id, pos).length - 1;
  }

  /** a position and everything below it; an AM also covers RM-reporting staff in its HQs */
  private withBelow(id: string, pos: PositionItem[]): string[] {
    const ids = [id];
    for (let i = 0; i < ids.length; i++) {
      const hqs = pos.find(p => p.id === ids[i])?.hqs ?? [];
      // RMs under a Sr. RM are peers with their own teams: never removed with it
      pos.filter(p => (p.parent === ids[i] && p.level !== 'RM') || (p.hq && hqs.includes(p.hq)))
        .forEach(p => { if (!ids.includes(p.id)) ids.push(p.id); });
    }
    return ids;
  }

  nextCode(level: string, regionId: string, hqId?: string): string {
    const base = `${level}_${(hqId ? this.region(hqId) : this.region(regionId))?.code ?? 'X'}`;
    const taken = this.store.data().pos.filter(p => p.div === this.store.division()).map(p => p.code);
    let n = 1;
    while (taken.includes(`${base}_${n}`)) n++;
    return `${base}_${n}`;
  }

  save(d: PositionDraft): FieldError | null {
    const div = this.store.division();
    const db = this.store.data();
    const old = this.position(d.id);
    const isNew = !old;
    const isRm = d.level === 'RM', isAm = d.level === 'AM', staff = !isRm && !isAm;

    const code = clean(d.code) || (old?.code ?? this.nextCode(d.level, d.region, staff ? d.hq : undefined));
    if (isRm && !d.title.trim()) return { field: 'title', message: 'Title is required' };
    if ((isRm || isAm) && !d.phq) return { field: 'phq', message: 'Select the primary HQ' };
    if (db.pos.some(x => x.id !== d.id && x.div === div && x.code === code)) return { field: 'code', message: `Position code ${code} already exists` };
    if (staff && isNew && db.pos.some(x => x.hq === d.hq)) return { field: 'form', message: 'This HQ already has a PTSE / TSE position.' };
    if (isNew && this.full(d.region, kind(d.level) as 'rm' | 'am' | 'rep')) {
      return { field: 'form', warn: true, message: 'Limit reached for this region. Change the size in Geography > Region.' };
    }

    const parent = isRm && d.senior ? '' : d.parent;
    if (isRm) {
      if (old?.senior && !d.senior && db.pos.some(p => p.level === 'RM' && p.parent === old.id)) {
        return { field: 'senior', message: 'Move the RMs reporting to this Sr. RM first' };
      }
      if (parent && !this.seniorRms(d.region, d.id).some(p => p.id === parent)) {
        return { field: 'parent', message: 'Select a Sr. RM of the same zone' };
      }
    }

    if (staff) {
      const am = this.amOwning(d.hq ?? '');
      const boss = this.position(d.parent);
      const directRm = !am && boss?.level === 'RM' && boss.region === d.region && this.region(d.hq ?? '')?.reportsTo === 'RM';
      if (!directRm && (!am || (d.parent !== am.id && d.parent !== am.parent))) return { field: 'form', message: 'Select the AM or RM of this HQ' };
    }

    if (staff && isNew && this.region(d.hq ?? '')?.reportsTo === 'NONE') {
      return { field: 'form', message: 'This HQ is set to have no PTSE / TSE.' };
    }

    let hqs = d.hqs;
    if (isAm) {
      const direct = (id: string) => this.region(id)?.reportsTo === 'RM';
      if (direct(d.phq)) return { field: 'phq', message: `HQ ${this.geoName(d.phq)} is direct to RM, so it cannot have an AM` };
      hqs = [...new Set([d.phq, ...d.hqs.filter(h => !direct(h))])];
      const clash = hqs.find(h => this.amOwning(h, d.id));
      if (clash) return { field: clash === d.phq ? 'phq' : 'others', message: `HQ ${this.geoName(clash)} already belongs to ${this.amOwning(clash, d.id)?.code}` };
      if (db.pos.some(x => x.hq && old?.hqs?.includes(x.hq) && !hqs.includes(x.hq) && this.region(x.hq)?.reportsTo !== 'RM')) {
        return { field: 'others', message: 'Remove the staff of an HQ before unticking it' };
      }
    }

    this.store.commit(w => {
      const base = { level: d.level, code };
      const extra: Partial<PositionItem> = {};
      if (isRm) Object.assign(extra, { title: d.title.trim(), sub: d.sub.trim(), phq: d.phq, senior: d.senior, parent });
      if (isAm) Object.assign(extra, { phq: d.phq, hqs });
      if (staff) extra.parent = d.parent;
      const target = old ? w.pos.find(p => p.id === old.id) : undefined;
      if (target) Object.assign(target, base, extra);
      else w.pos.push({
        id: uid(), div, region: d.region, parent: d.parent, emp: '', name: '', charge: 'Regular', from: '',
        ...(staff ? { hq: d.hq } : {}), ...base, ...extra,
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
      db.pos.filter(x => x.level === 'RM' && ids.includes(x.parent)).forEach(x => x.parent = '');
    });
    this.core.success(`Position removed: ${p?.code ?? ''}`);
  }
}
