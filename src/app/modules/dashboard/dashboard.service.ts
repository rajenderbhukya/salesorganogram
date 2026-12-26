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
  rm?: number | null; am?: number | null;
  /** zone only: employee id of its ZM / SM / DM */
  mgr?: string;
}

export interface PositionItem {
  id: string; div: string; region: string; level: string; code: string; parent: string;
  emp: string; name: string; charge: string; from: string;
  /** RM / AM only: Sr. RM or Sr. AM */
  senior?: boolean;
  /** Sr. RM / Sr. AM only: does it have RMs / AMs under it? */
  team?: boolean;
  /** Sr. RM only: regions (of its state) it looks after */
  regions?: string[];
  title?: string; sub?: string; phq?: string; hq?: string;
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

const KEY = 'hrmsSalesOrg_v4';

export const kind = (level: string) => (level === 'RM' ? 'rm' : level === 'AM' ? 'am' : 'rep');
export type LevelKey = 'rm' | 'am' | 'rep';
/** Sr. RM counts as RM and Sr. AM as AM: one position limit per level */
export const kindOf = (p: PositionItem): LevelKey => kind(p.level);
/** blank (null) RM / AM limit = unlimited, 0 = the level does not exist */
export const hasRmLevel = (r?: GeoItem) => r?.rm !== 0;
export const hasAmLevel = (r?: GeoItem) => r?.am !== 0;
/** nearest RM / Sr. RM above a position */
export const rmAbove = (pos: PositionItem[], p?: PositionItem): PositionItem | undefined => {
  let cur = pos.find(x => x.id === p?.parent);
  while (cur && cur.level !== 'RM') cur = pos.find(x => x.id === cur!.parent);
  return cur;
};
export const MAX_PER_HQ = 50;
/** next `n` codes like PTSE_THANE_01 (level + region code + running number) */
export function nextCodes(db: Db, div: string, level: string, regionId: string, n: number): string[] {
  const base = `${level}_${db.geo.find(g => g.id === regionId)?.code ?? 'X'}_`;
  const used = new Set(db.pos.filter(p => p.div === div && p.code.startsWith(base)).map(p => Number(p.code.slice(base.length))));
  const out: string[] = [];
  for (let i = 1; out.length < n; i++) if (!used.has(i)) out.push(base + String(i).padStart(2, '0'));
  return out;
}
export const uid = () => Math.random().toString(36).slice(2, 9);

function seed(): Db {
  const div = 'HEALION';
  const geo: GeoItem[] = [], pos: PositionItem[] = [];
  const g = (id: string, type: GeoItem['type'], up: string, code: string, name: string, more: Partial<GeoItem> = {}) =>
    geo.push({ id, div, type, up, code, name, desc: '', sap: '', ...more });
  const P = (id: string, region: string, level: string, code: string, parent: string, emp: string, name: string, more: Partial<PositionItem> = {}) =>
    pos.push({ id, div, region, level, code, parent, emp, name, charge: 'Regular', from: emp ? '2026-12-01' : '', ...more });
  g('z1', 'zone', '', 'MUMBAI', 'Mumbai');
  g('s1', 'state', 'z1', 'MH', 'Maharashtra');

  const region = (rid: string, code: string, name: string, rm: [string, string], teams: [[string, string] | null, string][]) => {
    g(rid, 'region', 's1', code, name, { rm: null, am: null, mgr: '103578' });
    const home = `${rid}-home`;
    g(home, 'hq', rid, `MUMBAI_${code}`, 'Mumbai');
    const rmId = `${rid}-rm`;
    P(rmId, rid, 'RM', `RM_${code}_01`, '', rm[0], rm[1], { phq: home, title: name, sub: 'MUMBAI' });
    let am = 0, n = 0;
    // each row: HQ | designation | employee code | name
    for (const [boss, rows] of teams) {
      let parent = rmId;
      if (boss) {
        parent = `${rid}-am${++am}`;
        P(parent, rid, 'AM', `AM_${code}_0${am}`, rmId, boss[0], boss[1], { phq: home });
      }
      for (const row of rows.trim().split('\n')) {
        const [hq, level, emp, who] = row.trim().split('|');
        const id = `${rid}-${++n}`;
        g(`${id}-hq`, 'hq', rid, `${code}_${n}`, hq);
        P(id, rid, level, `PTSE_${code}_${String(n).padStart(2, '0')}`, parent, emp, who, { hq: `${id}-hq` });
      }
    }
  };

  region('r1', 'THANE', 'Thane Metro', ['TBD', 'Aves Abdul Gafoor Shaikh'], [
    [null, `Kalyan (E)|TM|109963|Shrikant Sudhir Mishra
      Bhiwandi I|PTSE|114783|Mohd Sharique Shamim Ansari
      Bhiwandi II|TM|109991|Mohd Zakir Anwar Javed Shaikh
      Ambarnath|TSE|106047|Awdhesh Kumar Tiwari
      Dombivali|TSE|112023|Prince Dubey`],
    [['111127', 'Rajesh Kumar Yadav'], `Panvel - II|TSE|114280|Ajaykumar Ramniwas Yadav
      Alibag-Pen|TSE|108896|Sagar Dattatrey Mhatre
      Mahad-Mangaon|TSE|111207|Samir Shantaram Pawar
      Panvel - I|TSE|111616|Vipin Kumar Upadhyay
      Ulhasnagar|TSE|109462|Priyanka Pravinkumar Patel
      Khargarh|TSE|112663|Sumit Kumar Dubey`],
    [['108490', 'Pradeep S Giri'], `Ghodbander Road|TSE|113522|Pradeep Laxmishankar Yadav
      Kalwa-Diwa|TSE|111945|Suraj Ramchandra Gupta
      Mumbra|TSE|111665|Mahendra Mohan Tondvalkar
      Thane (Vartak Nagar)|PTSE|114200|Adarsh Dayashankar Pal
      Thane|TSE|111946|Ramvilas Patiram Yadav`],
  ]);
  region('r2', 'ANDHERI', 'Andheri Metro', ['105413', 'Shaikh Aqeeb Javed Mansoor Ahmed'], [
    [['108818', 'Ashish Kumar'], `Vile Parle|TSE|112611|Himanshu Gond
      Santacruz|PTSE|114885|Shubham Sahu
      Bandra|TSE|113520|Mohd Nizam Choudhary
      Andheri - West|TSE||
      Andheri - East|TSE|113521|Ritesh Kumar Singh
      Kandivali - West|TSE|112466|Kishan Kumar Chauhan
      Kandivali - East|TSE|108083|Shivprakash A Yadav`],
    [['109858', 'Akashkumar Ramsurat Verma'], `Malad-East|TSE|113608|Arpit Singh
      Malad-West|TSE|114198|Muhammed Saquib Abdul Zahid Salmani
      Jogeshwari|TSE|112403|Darpan Kalpnath Jaiswar
      Goregaon (West)|PTSE|114585|Prashant Kumar Dubey
      Goregaon (East)|TSE|111453|Vikas Kumar
      Dahisar|TTSE|114983|Ajaykumar Kailash Yadav
      Mira Road|PTSE|114586|Shashikant Arjun Pise`],
    [['108897', 'Anilkumar Ramagya Vishwakarma'], `Vasai+Naigaon|TSE|111729|Ayyube Natthu Khan
      Nallasopara East|TSE|113611|Suryaprakash
      Nallasopara-West|TSE|113941|Kaushal Keshav Yadav
      Virar|TM|105671|Smita D Dhanu
      Palghar|PTSE|114784|Shivshankar Premkumar Sharma
      Borivali|TSE|114100|Patel Haji Shamsher
      Bhayander|TSE|111282|Shubham Pandey`],
  ]);
  return { geo, pos, log: [] };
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

    const region = db.geo.find(g => g.id === rid);
    const has = (k: LevelKey) => at.some(p => kindOf(p) === k);
    if (region?.rm !== 0) add(has('rm'), 'Add at least one RM position');
    at.filter(p => p.senior && p.team).forEach(p =>
      add(db.pos.some(c => c.level === p.level && c.parent === p.id), `Add ${p.level} under SR. ${p.level} ${p.code}`));
    add(hqs.length, 'Add HQs in Geography');
    rms.forEach(p => add(p.phq, `Select primary HQ for ${p.code}`));
    at.filter(p => p.level === 'AM').forEach(p => add(p.phq, `Select primary HQ for ${p.code}`));
    // every PTSE position of an HQ must be linked to an AM or RM (an HQ may have none)
    hqs.forEach(h => {
      const staff = db.pos.filter(p => p.hq === h.id);
      const open = staff.filter(p => !p.parent).length;
      if (staff.length) add(!open, `Link ${open} PTSE position(s) of HQ ${h.name}`);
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
      const n = (k: LevelKey) => at.filter(p => kindOf(p) === k).length;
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
          { label: 'TSE / PTSE', value: n('rep'), limit: '' },
          { label: 'HQ', value: hqs.filter(h => h.up === r.id).length, limit: '' },
        ].filter(c => c.value > 0 || c.limit !== '0'),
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
      reportsTo: db.pos.find(x => x.id === p.parent)?.code ?? (p.hq ? 'Not linked' : zoneManagerLabel(db.geo, p.region)),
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
