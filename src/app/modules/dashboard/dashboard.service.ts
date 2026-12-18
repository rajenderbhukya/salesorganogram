import { Injectable, computed, signal } from '@angular/core';
import { levelName, zoneManagerLabel } from '../Org hierarchy/org-hierarchy';

/**
 * Single in-memory store for the whole Sales Organization module
 * (geography, positions, team) plus the shared Division / Region selection.
 *
 * Dummy data is seeded below and persisted in localStorage so created /
 * edited records survive a refresh. Replace `load()` / `commit()` with API
 * calls when the backend is ready; the feature services and screens only talk
 * to this class.
 */

export const DIVISIONS = ['HEALION', 'HETERO', 'GENEX', 'PTS'] as const;
export type Division = (typeof DIVISIONS)[number];

export interface GeoItem {
  id: string; div: string; type: 'zone' | 'state' | 'region' | 'hq';
  up: string; code: string; name: string; desc: string; sap: string;
  rm?: number | null; am?: number | null; rep?: number | null; hqs?: number | null;
  /** HQ only: who its PTSE / TSE reports to (blank = AM) */
  reportsTo?: 'RM' | 'AM' | 'NONE';
  /** zone only: employee id of its ZM / SM / DM */
  mgr?: string;
}

export interface PositionItem {
  id: string; div: string; region: string; level: string; code: string; parent: string;
  emp: string; name: string; charge: string; from: string;
  /** RM only: promoted to Sr. RM; other RMs of the zone may report to this position */
  senior?: boolean;
  title?: string; sub?: string; phq?: string; hq?: string; hqs?: string[];
}

export interface LogItem {
  div: string; code: string; action: string; emp: string; name: string; charge: string; date: string;
}

export interface Db {
  geo: GeoItem[]; pos: PositionItem[]; log: LogItem[];
  /** changed reporting lines: employee id -> boss id */
  boss?: Record<string, string>;
}

export type RegionState = 'pending' | 'ready' | 'mapped';

export interface RegionRow {
  id: string; name: string; path: string; pct: number; state: RegionState;
  pending: string[]; filled: number; total: number;
  counts: { label: string; value: number; limit: string }[];
}

const KEY = 'hrmsSalesOrg_v3';

export const kind = (level: string) => (level === 'RM' ? 'rm' : level === 'AM' ? 'am' : 'rep');
/** PTSE / TSE a region needs: its HQ count, less the HQs set to have none. */
export const repLimit = (geo: GeoItem[], r: GeoItem): number | null =>
  r.rep == null ? null : Math.max(0, r.rep - geo.filter(h => h.type === 'hq' && h.up === r.id && h.reportsTo === 'NONE').length);
export const uid = () => Math.random().toString(36).slice(2, 9);

function seed(): Db {
  const g = (div: string, id: string, type: GeoItem['type'], up: string, code: string, name: string, desc = '', sap = ''): GeoItem =>
    ({ id, div, type, up, code, name, desc, sap });
  const region = (div: string, id: string, up: string, code: string, name: string, rm: number, am: number, rep: number, desc = ''): GeoItem =>
    ({ ...g(div, id, 'region', up, code, name, desc), rm, am, rep, hqs: rep });
  const P = (div: string, id: string, reg: string, level: string, code: string, parent: string, more: Partial<PositionItem> = {}): PositionItem =>
    ({ id, div, region: reg, level, code, parent, emp: '', name: '', charge: 'Regular', from: '', ...more });
  const who = (emp: string, name: string, charge = 'Regular', from = '2026-11-01') => ({ emp, name, charge, from });
  const H = 'HEALION', T = 'HETERO';

  return {
    geo: [
      { ...g(H, 'z1', 'zone', '', 'WEST', 'West', 'Western zone'), mgr: 'E010' },
      g(H, 's1', 'state', 'z1', 'MH', 'Maharashtra'),
      g(H, 's2', 'state', 'z1', 'GJ', 'Gujarat'),
      region(H, 'r1', 's1', 'MUM', 'Mumbai', 2, 3, 10, 'Mumbai metro'),
      region(H, 'r2', 's1', 'PUN', 'Pune', 2, 3, 10),
      region(H, 'r3', 's1', 'NAG', 'Nagpur', 1, 2, 8),
      region(H, 'r4', 's2', 'AHM', 'Ahmedabad', 1, 2, 6),
      g(H, 'h1', 'hq', 'r1', 'DADAR', 'Dadar', '', 'HQ1001'),
      g(H, 'h2', 'hq', 'r1', 'ANDHERI', 'Andheri', '', 'HQ1002'),
      g(H, 'h3', 'hq', 'r1', 'THANE', 'Thane', '', 'HQ1003'),
      g(H, 'h4', 'hq', 'r2', 'KOTHRUD', 'Kothrud', '', 'HQ1101'),
      g(H, 'h5', 'hq', 'r2', 'HADAPSAR', 'Hadapsar', '', 'HQ1102'),
      g(H, 'h6', 'hq', 'r3', 'SITABULDI', 'Sitabuldi', '', 'HQ1201'),
      g(H, 'h7', 'hq', 'r3', 'WARDHA', 'Wardha', '', 'HQ1202'),
      g(H, 'h8', 'hq', 'r4', 'NAVRANGPURA', 'Navrangpura', '', 'HQ1301'),
      g(H, 'h9', 'hq', 'r4', 'SATELLITE', 'Satellite', '', 'HQ1302'),
      { ...g(T, 'z2', 'zone', '', 'EAST', 'East', 'Eastern zone'), mgr: 'E011' },
      g(T, 's3', 'state', 'z2', 'WB', 'West Bengal'),
      region(T, 'r5', 's3', 'KOL', 'Kolkata', 1, 2, 6),
      g(T, 'h10', 'hq', 'r5', 'SALTLAKE', 'Salt Lake', '', 'HQ2001'),
      g(T, 'h11', 'hq', 'r5', 'HOWRAH', 'Howrah', '', 'HQ2002'),
    ],
    pos: [
      P(H, 'a', 'r1', 'RM', 'RM_MUM_1', '', { title: 'Healion MUM', sub: 'MUMBAI', phq: 'h1', ...who('E101', 'Asha Kulkarni') }),
      P(H, 'b', 'r1', 'AM', 'AM_MUM_1', 'a', { phq: 'h1', hqs: ['h1', 'h2'], ...who('E102', 'Ravi Menon') }),
      P(H, 'c', 'r1', 'PTSE', 'PTSE_ANDHERI_1', 'b', { hq: 'h2', ...who('E103', 'Meena Shah', 'Acting', '2026-12-01') }),
      P(H, 'd', 'r1', 'AM', 'AM_MUM_2', 'a', { phq: 'h3', hqs: ['h3'], ...who('E102', 'Ravi Menon', 'Additional charge', '2026-12-01') }),
      P(H, 'e', 'r1', 'TSE', 'TSE_THANE_1', 'd', { hq: 'h3' }),
      P(H, 'f', 'r2', 'RM', 'RM_PUN_1', '', { title: 'Healion PUNE', sub: 'PUNE', phq: 'h4' }),
      P(H, 'i', 'r2', 'AM', 'AM_PUN_1', 'f', { phq: 'h4', hqs: ['h4', 'h5'] }),
      P(H, 'j', 'r2', 'PTSE', 'PTSE_HADAPSAR_1', 'i', { hq: 'h5' }),
      P(H, 'k', 'r3', 'RM', 'RM_NAG_1', '', { title: 'Healion NAG', sub: 'NAGPUR', phq: 'h6' }),
      P(H, 'l', 'r4', 'RM', 'RM_AHM_1', '', { title: 'Healion AHM', sub: 'AHMEDABAD', phq: 'h8', ...who('E201', 'Kiran Patel') }),
      P(H, 'm', 'r4', 'AM', 'AM_AHM_1', 'l', { phq: 'h8', hqs: ['h8', 'h9'], ...who('E202', 'Neha Desai') }),
      P(H, 'n', 'r4', 'PTSE', 'PTSE_SATELLITE_1', 'm', { hq: 'h9', ...who('E203', 'Imran Qureshi') }),
      P(T, 'o', 'r5', 'RM', 'RM_KOL_1', '', { title: 'Hetero KOL', sub: 'KOLKATA', phq: 'h10', ...who('E301', 'Sourav Ghosh') }),
      P(T, 'p', 'r5', 'AM', 'AM_KOL_1', 'o', { phq: 'h10', hqs: ['h10', 'h11'], ...who('E302', 'Tanmoy Roy') }),
      P(T, 'q', 'r5', 'TSE', 'TSE_HOWRAH_1', 'p', { hq: 'h11', ...who('E303', 'Debjani Sen') }),
    ],
    log: [
      { div: H, code: 'PTSE_ANDHERI_1', action: 'Assigned', emp: 'E103', name: 'Meena Shah', charge: 'Acting', date: '2026-12-01' },
      { div: H, code: 'AM_MUM_2', action: 'Assigned', emp: 'E102', name: 'Ravi Menon', charge: 'Additional charge', date: '2026-12-01' },
      { div: H, code: 'PTSE_SATELLITE_1', action: 'Assigned', emp: 'E203', name: 'Imran Qureshi', charge: 'Regular', date: '2026-11-18' },
      { div: H, code: 'AM_AHM_1', action: 'Assigned', emp: 'E202', name: 'Neha Desai', charge: 'Regular', date: '2026-11-12' },
      { div: H, code: 'RM_MUM_1', action: 'Assigned', emp: 'E101', name: 'Asha Kulkarni', charge: 'Regular', date: '2026-11-01' },
    ],
  };
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  readonly divisions = DIVISIONS;
  readonly division = signal<Division>('HEALION');
  private readonly db = signal<Db>(this.load());

  /** read-only snapshot of all records (reactive) */
  readonly data = this.db.asReadonly();

  /** region picked on the Position / Team screens (shared between them) */
  readonly regionId = signal('');

  /** Apply a change to a copy of the data, then publish + persist it. */
  commit(mutate: (db: Db) => void) {
    const next = structuredClone(this.db());
    mutate(next);
    this.db.set(next);
    this.persist(next);
  }

  /** Back to the original dummy data. */
  reset() {
    const fresh = seed();
    this.db.set(fresh);
    this.persist(fresh);
  }

  private persist(d: Db) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full / blocked */ }
  }

  constructor() {
    // keep in sync when the prototype / another tab writes the same key
    window.addEventListener('storage', e => { if (e.key === KEY) this.reload(); });
  }

  setDivision(d: string) {
    if ((DIVISIONS as readonly string[]).includes(d)) this.division.set(d as Division);
  }

  reload() { this.db.set(this.load()); }

  private load(): Db {
    try {
      const x = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (x && Array.isArray(x.geo) && Array.isArray(x.pos)) {
        x.log = x.log ?? [];
        x.geo.forEach((r: GeoItem) => {
          if (r.type === 'region') { r.hqs = r.rep ?? r.hqs; r.rep = r.hqs; }
        });
        return x as Db;
      }
    } catch { /* fall through to sample data */ }
    return seed();
  }

  /** Same completeness rules as the prototype's Position Mapping tab. */
  progress(db: Db, rid: string) {
    const hqs = db.geo.filter(h => h.type === 'hq' && h.up === rid);
    const at = db.pos.filter(p => p.region === rid);
    const rms = at.filter(p => p.level === 'RM');
    const pending: string[] = [];
    let total = 0;
    const add = (ok: unknown, msg: string) => { total++; if (!ok) pending.push(msg); };

    add(rms.length, 'Add at least one RM position');
    add(hqs.length, 'Add HQs in Geography');
    rms.forEach(p => add(p.phq, `Select primary HQ for ${p.code}`));
    at.filter(p => p.level === 'AM').forEach(p => add(p.phq, `Select primary HQ for ${p.code}`));
    hqs.forEach(h => {
      const am = db.pos.find(p => p.level === 'AM' && p.hqs?.includes(h.id));
      const direct = !am && h.reportsTo === 'RM';
      add((am && (h.reportsTo === 'NONE' || am.phq === h.id)) || ((am || direct) && db.pos.some(p => p.hq === h.id)),
        am || direct ? `Add PTSE / TSE for HQ ${h.name}` : `Link HQ ${h.name} to an AM`);
    });
    return { pending, done: !pending.length, pct: Math.floor(((total - pending.length) * 100) / total) };
  }

  readonly summary = computed(() => {
    const db = this.db(), div = this.division();
    const geo = db.geo.filter(x => x.div === div);
    const pos = db.pos.filter(p => p.div === div);
    const byId = (id?: string) => db.geo.find(x => x.id === id);
    const lim = (v: number | null | undefined) => (v == null ? '∞' : String(v));

    const regions = geo.filter(x => x.type === 'region');
    const hqs = geo.filter(x => x.type === 'hq');

    const regionRows: RegionRow[] = regions.map(r => {
      const at = pos.filter(p => p.region === r.id);
      const n = (k: string) => at.filter(p => kind(p.level) === k).length;
      const pr = this.progress(db, r.id);
      const staffed = at.some(p => p.emp);
      const st = byId(r.up), zone = byId(st?.up);
      return {
        id: r.id, name: r.name, path: [zone?.name, st?.name].filter(Boolean).join(' › '),
        pct: pr.pct, pending: pr.pending,
        state: !pr.done ? 'pending' : staffed ? 'mapped' : 'ready',
        filled: at.filter(p => p.emp).length, total: at.length,
        counts: [
          { label: 'RM', value: n('rm'), limit: lim(r.rm) },
          { label: 'AM', value: n('am'), limit: lim(r.am) },
          { label: 'TSE / PTSE', value: n('rep'), limit: lim(repLimit(geo, r)) },
          { label: 'HQ', value: hqs.filter(h => h.up === r.id).length, limit: lim(r.hqs) },
        ],
      };
    });

    const filled = pos.filter(p => p.emp).length;
    const roles = [['rm', 'Regional Manager'], ['am', 'Area Manager'], ['rep', 'TSE / PTSE']].map(([k, label]) => {
      const list = pos.filter(p => kind(p.level) === k);
      const f = list.filter(p => p.emp).length;
      return { key: k, label, total: list.length, filled: f, pct: list.length ? Math.round((f * 100) / list.length) : 0 };
    });

    const vacancies = pos.filter(p => !p.emp).map(p => ({
      code: p.code, level: levelName(p),
      region: byId(p.region)?.name ?? '—',
      reportsTo: db.pos.find(x => x.id === p.parent)?.code ?? zoneManagerLabel(db.geo, p.region),
    }));

    return {
      kpis: {
        regions: regions.length, hqs: hqs.length, positions: pos.length, filled,
        vacant: pos.length - filled,
        acting: pos.filter(p => p.emp && p.charge !== 'Regular').length,
        fillPct: pos.length ? Math.round((filled * 100) / pos.length) : 0,
        setupDone: regionRows.filter(r => r.state !== 'pending').length,
      },
      roles, regionRows, vacancies,
      log: db.log.filter(l => l.div === div).slice(0, 6),
    };
  });
}
