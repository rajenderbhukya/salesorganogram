import { Injectable, inject } from '@angular/core';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';
import type { BossMap } from '../Org hierarchy/org-hierarchy';
import { DashboardService, GeoItem, MAX_PER_HQ, Db, kindOf, nextCodes, uid } from '../dashboard/dashboard.service';

export type GeoType = GeoItem['type'];
export type SizeKey = 'rm' | 'am' | 'rep' | 'hqs';

export const GEO_TYPES: GeoType[] = ['zone', 'state', 'region', 'hq'];
export const GEO_LABEL: Record<GeoType, string> = { zone: 'Zone', state: 'State', region: 'Region', hq: 'HQ' };
export const GEO_PARENT: Record<GeoType, GeoType | ''> = { zone: '', state: 'zone', region: 'state', hq: 'region' };

export interface GeoDraft {
  id?: string; type: GeoType; up: string; code: string; name: string; desc: string; sap: string;
  rm: number | null; am: number | null;
  mgr: string;
  /** HQ only: PTSE positions fixed to it */
  ptse?: number;
  /** reporting lines edited in the hierarchy: employee id -> new boss id */
  bosses: BossMap;
}
export interface HqRow { code: string; name: string; sap: string; desc: string; ptse: string; }

const clean = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '_');

@Injectable({ providedIn: 'root' })
export class GeographyService {
  private readonly store = inject(DashboardService);
  private readonly core = inject(CoreService);

  list(type: GeoType, up?: string): GeoItem[] {
    const div = this.store.division();
    return this.store.data().geo.filter(x => x.div === div && x.type === type && (up === undefined || x.up === up));
  }

  get(id: string | null | undefined): GeoItem | undefined {
    return id ? this.store.data().geo.find(x => x.id === id) : undefined;
  }

  name(id: string): string { return this.get(id)?.name ?? '—'; }

  /** "West › Maharashtra" style path for a state / region / hq */
  path(g: GeoItem): string {
    const parts: string[] = [];
    let cur = this.get(g.up);
    while (cur) { parts.unshift(cur.name); cur = this.get(cur.up); }
    return parts.join(' › ');
  }

  count(regionId: string, k: SizeKey): number {
    const db = this.store.data();
    return k === 'hqs'
      ? db.geo.filter(x => x.type === 'hq' && x.up === regionId).length
      : db.pos.filter(p => p.region === regionId && kindOf(p) === k).length;
  }

  /** Reason a record cannot be removed, or '' when it is free. */
  usage(g: GeoItem): string {
    const db = this.store.data();
    if (db.geo.some(x => x.up === g.id)) return 'Has child records';
    if (g.type === 'region' && db.pos.some(p => p.region === g.id)) return 'Used in position mapping';
    if (g.type === 'hq' && db.pos.some(p => p.phq === g.id || (p.hq === g.id && (p.emp || p.parent)))) return 'Used in position mapping';
    return '';
  }

  staffCount(hqId: string): number { return this.store.data().pos.filter(p => p.hq === hqId).length; }

  /** why an HQ cannot have `want` PTSE positions, or '' */
  private ptseProblem(hqId: string | undefined, want: number): string {
    if (!Number.isInteger(want) || want < 0 || want > MAX_PER_HQ) return `Enter 0 to ${MAX_PER_HQ}`;
    const have = hqId ? this.store.data().pos.filter(p => p.hq === hqId) : [];
    const filled = have.filter(p => p.emp).length;
    return want < filled ? `${filled} position(s) have a person, so the count cannot be lower` : '';
  }

  /** create or remove (vacant, unlinked first) PTSE positions until the HQ has `want` */
  private setStaff(db: Db, div: string, region: string, hq: string, want: number) {
    const have = db.pos.filter(p => p.hq === hq);
    have.filter(p => p.region !== region).forEach(p => {
      p.region = region;
      p.code = nextCodes(db, div, 'PTSE', region, 1)[0];
    });
    if (want > have.length) {
      nextCodes(db, div, 'PTSE', region, want - have.length).forEach(code => db.pos.push({
        id: uid(), div, region, level: 'PTSE', code, hq, parent: '', emp: '', name: '', charge: 'Regular', from: '',
      }));
    } else {
      const drop = have.filter(p => !p.emp)
        .sort((a, b) => Number(!!a.parent) - Number(!!b.parent) || b.code.localeCompare(a.code, undefined, { numeric: true }))
        .slice(0, have.length - want).map(p => p.id);
      db.pos = db.pos.filter(p => !drop.includes(p.id));
    }
  }

  save(d: GeoDraft): FieldError | null {
    const div = this.store.division();
    const code = clean(d.code), name = d.name.trim();
    const old = this.get(d.id);
    const parentType = GEO_PARENT[d.type];

    if (!code) return { field: 'code', message: 'Code is required' };
    if (!name) return { field: 'name', message: 'Name is required' };
    if (d.type === 'region' && !d.mgr) return { field: 'mgr', message: 'Select the ZM / SM / DM of this region' };
    if (parentType && !d.up) return { field: 'up', message: `Select a ${GEO_LABEL[parentType as GeoType]}` };
    if (this.store.data().geo.some(y => y.id !== d.id && y.div === div && y.type === d.type && y.code === code)) {
      return { field: 'code', message: `Code ${code} already exists` };
    }

    if (d.type === 'hq' && (!old || old.up !== d.up)) {
      if (old && this.usage(old)) return { field: 'up', message: 'This HQ is in use, so its region cannot change' };
    }

    if (d.type === 'region') {
      if (d.rm === 0 && d.am === 0) return { field: 'rm', message: 'A region needs at least one manager level' };
      const sizes: [SizeKey, number | null, string][] = [
        ['rm', d.rm, 'RM'], ['am', d.am, 'AM'],
      ];
      for (const [k, v, label] of sizes) {
        if (v != null && v < 0) return { field: k, message: `${label} limit cannot be negative` };
        if (old && v != null && this.count(old.id, k) > v) {
          return { field: k, message: `${label} limit cannot be lower than the ${this.count(old.id, k)} already created` };
        }
      }
    }

    if (d.type === 'hq') {
      const problem = this.ptseProblem(old?.id, d.ptse ?? 0);
      if (problem) return { field: 'ptse', message: problem };
    }

    this.store.commit(db => {
      const fields: Partial<GeoItem> = { code, name, up: d.up, desc: d.desc.trim() };
      if (d.type === 'region') {
        fields.mgr = d.mgr;
        db.boss = { ...db.boss, ...d.bosses };
      }
      if (d.type === 'hq') Object.assign(fields, { sap: d.sap.trim() });
      if (d.type === 'region') Object.assign(fields, { rm: d.rm, am: d.am });
      const target = old ? db.geo.find(x => x.id === old.id) : undefined;
      if (target) Object.assign(target, fields);
      // add only when creating; editing must not push a second copy
      const id = old?.id ?? uid();
      if (!target) db.geo.push({ id, div, type: d.type, up: '', desc: '', sap: '', ...fields } as GeoItem);
      if (d.type === 'hq') this.setStaff(db, div, d.up, id, d.ptse ?? 0);
    });
    this.core.success(`${GEO_LABEL[d.type]} ${old ? 'updated' : 'created'}: ${name}`);
    return null;
  }

  /** Bulk create HQs under one region. */
  saveHqs(up: string, rows: HqRow[]): FieldError | null {
    const div = this.store.division();
    const filled = rows.filter(r => r.code.trim() || r.name.trim() || r.sap.trim() || r.desc.trim());
    if (!up) return { field: 'up', message: 'Select a region' };
    if (!filled.length) return { field: 'code', row: 0, message: 'Enter at least one HQ' };

    const codes = this.list('hq').map(h => h.code);
    for (const [i, r] of filled.entries()) {
      const row = rows.indexOf(r);
      const c = clean(r.code);
      if (!c) return { field: 'code', row, message: 'Code is required' };
      if (!r.name.trim()) return { field: 'name', row, message: 'Name is required' };
      if (codes.includes(c)) return { field: 'code', row, message: `Code ${c} already exists` };
      codes.push(c);
      const problem = this.ptseProblem(undefined, Number(r.ptse));
      if (problem) return { field: 'ptse', row, message: problem };
    }
    this.store.commit(db => {
      filled.forEach(r => {
        const id = uid();
        db.geo.push({ id, div, type: 'hq', up, code: clean(r.code), name: r.name.trim(), sap: r.sap.trim(), desc: r.desc.trim() });
        this.setStaff(db, div, up, id, Number(r.ptse));
      });
    });
    this.core.success(`${filled.length} HQ${filled.length > 1 ? 's' : ''} created in ${this.name(up)}`);
    return null;
  }

  remove(id: string): boolean {
    const g = this.get(id);
    if (!g || this.usage(g)) return false;
    this.store.commit(db => { db.geo = db.geo.filter(x => x.id !== id); db.pos = db.pos.filter(p => p.hq !== id); });
    this.core.success(`${GEO_LABEL[g.type]} removed: ${g.name}`);
    return true;
  }
}
