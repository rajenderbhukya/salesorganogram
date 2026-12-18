import { Injectable, inject } from '@angular/core';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';
import type { BossMap } from '../Org hierarchy/org-hierarchy';
import { DashboardService, GeoItem, kind, uid } from '../dashboard/dashboard.service';

export type GeoType = GeoItem['type'];
export type SizeKey = 'rm' | 'am' | 'rep' | 'hqs';

export const GEO_TYPES: GeoType[] = ['zone', 'state', 'region', 'hq'];
export const GEO_LABEL: Record<GeoType, string> = { zone: 'Zone', state: 'State', region: 'Region', hq: 'HQ' };
export const GEO_PARENT: Record<GeoType, GeoType | ''> = { zone: '', state: 'zone', region: 'state', hq: 'region' };

export interface GeoDraft {
  id?: string; type: GeoType; up: string; code: string; name: string; desc: string; sap: string;
  rm: number | null; am: number | null; rep: number | null;
  reportsTo: 'RM' | 'AM' | 'NONE';
  mgr: string;
  /** reporting lines edited in the hierarchy: employee id -> new boss id */
  bosses: BossMap;
}
export interface HqRow { code: string; name: string; sap: string; desc: string; reportsTo: 'RM' | 'AM' | 'NONE'; }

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
      : db.pos.filter(p => p.region === regionId && kind(p.level) === k).length;
  }

  /** Reason a record cannot be removed, or '' when it is free. */
  usage(g: GeoItem): string {
    const db = this.store.data();
    if (db.geo.some(x => x.up === g.id)) return 'Has child records';
    if (g.type === 'region' && db.pos.some(p => p.region === g.id)) return 'Used in position mapping';
    if (g.type === 'hq' && db.pos.some(p => p.hq === g.id || p.phq === g.id || p.hqs?.includes(g.id))) return 'Used in position mapping';
    return '';
  }

  private hqLeft(regionId: string): number {
    const r = this.get(regionId);
    return r?.hqs == null ? Infinity : r.hqs - this.count(regionId, 'hqs');
  }

  hqsLeft(regionId: string): number { return this.hqLeft(regionId); }

  save(d: GeoDraft): FieldError | null {
    const div = this.store.division();
    const code = clean(d.code), name = d.name.trim();
    const old = this.get(d.id);
    const parentType = GEO_PARENT[d.type];

    if (!code) return { field: 'code', message: 'Code is required' };
    if (!name) return { field: 'name', message: 'Name is required' };
    if (d.type === 'zone' && !d.mgr) return { field: 'mgr', message: 'Select the ZM / SM / DM of this zone' };
    if (parentType && !d.up) return { field: 'up', message: `Select a ${GEO_LABEL[parentType as GeoType]}` };
    if (this.store.data().geo.some(y => y.id !== d.id && y.div === div && y.type === d.type && y.code === code)) {
      return { field: 'code', message: `Code ${code} already exists` };
    }

    if (d.type === 'hq' && (!old || old.up !== d.up)) {
      if (old && this.usage(old)) return { field: 'up', message: 'This HQ is in use, so its region cannot change' };
      if (this.hqLeft(d.up) < 1) return { field: 'up', message: 'HQ limit reached for this region' };
    }

    if (d.type === 'region') {
      const sizes: [SizeKey, number | null, string][] = [['rm', d.rm, 'RM'], ['am', d.am, 'AM'], ['rep', d.rep, 'TSE / PTSE']];
      for (const [k, v, label] of sizes) {
        if (v != null && v < 0) return { field: k, message: `${label} limit cannot be negative` };
        if (old && v != null && this.count(old.id, k === 'rep' ? 'rep' : k) > v) {
          return { field: k, message: `${label} limit cannot be lower than the ${this.count(old.id, k)} already created` };
        }
      }
      if (old && d.rep != null && this.count(old.id, 'hqs') > d.rep) {
        return { field: 'rep', message: `HQ count cannot be lower than the ${this.count(old.id, 'hqs')} HQs already created` };
      }
    }

    if (d.type === 'hq' && d.reportsTo === 'NONE' && this.store.data().pos.some(p => p.hq === old?.id)) {
      return { field: 'reportsTo', message: 'Remove the PTSE / TSE position of this HQ first' };
    }

    if (d.type === 'hq' && d.reportsTo !== 'RM' && this.store.data().pos.some(p => p.hq === old?.id)
      && !this.store.data().pos.some(p => p.level === 'AM' && p.hqs?.includes(old?.id ?? ''))) {
      return { field: 'reportsTo', message: 'Link this HQ to an AM, or remove its PTSE / TSE, first' };
    }

    const holder = this.store.data().pos.find(p => p.level === 'AM' && p.hqs?.includes(old?.id ?? ''));
    if (d.type === 'hq' && d.reportsTo === 'RM' && holder && holder.phq === old?.id) {
      return { field: 'reportsTo', message: `This is the primary HQ of ${holder.code}. Change that AM's primary HQ first` };
    }

    this.store.commit(db => {
      const fields: Partial<GeoItem> = { code, name, up: d.up, desc: d.desc.trim() };
      if (d.type === 'zone') {
        fields.mgr = d.mgr;
        db.boss = { ...db.boss, ...d.bosses };
      }
      if (d.type === 'hq') Object.assign(fields, { sap: d.sap.trim(), reportsTo: d.reportsTo });
      if (d.type === 'region') Object.assign(fields, { rm: d.rm, am: d.am, rep: d.rep, hqs: d.rep });
      const target = old ? db.geo.find(x => x.id === old.id) : undefined;
      if (target) Object.assign(target, fields);
      // move an existing PTSE / TSE of this HQ to the newly chosen manager
      const am = db.pos.find(p => p.level === 'AM' && p.hqs?.includes(old?.id ?? ''));
      if (d.type === 'hq' && am) {
        db.pos.filter(p => p.hq === old?.id).forEach(p => p.parent = d.reportsTo === 'RM' ? am.parent : am.id);
        if (d.reportsTo === 'RM') am.hqs = am.hqs?.filter(id => id !== old?.id);
      }
      // add only when creating; editing must not push a second copy
      if (!target) db.geo.push({ id: uid(), div, type: d.type, up: '', desc: '', sap: '', ...fields } as GeoItem);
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
    if (filled.length > this.hqLeft(up)) {
      return { field: 'up', message: `Only ${this.hqLeft(up)} more HQ(s) allowed for this region` };
    }

    const codes = this.list('hq').map(h => h.code);
    for (const [i, r] of filled.entries()) {
      const row = rows.indexOf(r);
      const c = clean(r.code);
      if (!c) return { field: 'code', row, message: 'Code is required' };
      if (!r.name.trim()) return { field: 'name', row, message: 'Name is required' };
      if (codes.includes(c)) return { field: 'code', row, message: `Code ${c} already exists` };
      codes.push(c);
    }
    this.store.commit(db => {
      filled.forEach(r => db.geo.push({
        id: uid(), div, type: 'hq', up, code: clean(r.code), name: r.name.trim(), sap: r.sap.trim(), desc: r.desc.trim(), reportsTo: r.reportsTo,
      }));
    });
    this.core.success(`${filled.length} HQ${filled.length > 1 ? 's' : ''} created`);
    return null;
  }

  remove(id: string): boolean {
    const g = this.get(id);
    if (!g || this.usage(g)) return false;
    this.store.commit(db => { db.geo = db.geo.filter(x => x.id !== id); });
    this.core.success(`${GEO_LABEL[g.type]} removed: ${g.name}`);
    return true;
  }
}
