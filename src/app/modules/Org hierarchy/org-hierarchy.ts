import type { GeoItem, PositionItem } from '../dashboard/dashboard.service';

/**
 * People above the field force: MD -> VP -> ZM / SM / DM. A ZM may also report to an SM.
 * DUMMY DATA. Replace EMPLOYEES with your employee master / hierarchy API.
 */
export interface OrgEmployee { id: string; name: string; desg: string; reportsTo: string; }

export const ZONE_MANAGER_DESGS = ['ZM', 'SM', 'DM'];

export const EMPLOYEES: OrgEmployee[] = [
  { id: 'E001', name: 'Suresh Reddy', desg: 'MD', reportsTo: '' },
  { id: 'E002', name: 'Priya Nair', desg: 'VP', reportsTo: 'E001' },
  { id: '103578', name: 'Mohd Zahid Mohd Sadique', desg: 'DM', reportsTo: 'E002' },
  { id: 'E010', name: 'Arjun Rao', desg: 'ZM', reportsTo: 'E002' },
  { id: 'E011', name: 'Farah Khan', desg: 'SM', reportsTo: 'E002' },
  { id: 'E012', name: 'Vikram Singh', desg: 'DM', reportsTo: 'E002' },
];

export const employee = (id?: string) => EMPLOYEES.find(e => e.id === id);

/** reporting lines changed in the app: employee id -> boss id (wins over EMPLOYEES) */
export type BossMap = Record<string, string>;

export const bossOf = (id: string, changed: BossMap = {}) => changed[id] ?? employee(id)?.reportsTo ?? '';

/** the person and everyone above, top (MD) first */
export function chainOf(id: string, changed: BossMap = {}): OrgEmployee[] {
  const out: OrgEmployee[] = [];
  for (let e = employee(id); e && !out.includes(e); e = employee(bossOf(e.id, changed))) out.unshift(e);
  return out;
}

export const levelName = (p: PositionItem) => (p.senior ? `SR. ${p.level}` : p.level);

export function zoneOf(geo: GeoItem[], regionId: string): GeoItem | undefined {
  const up = (id?: string) => geo.find(g => g.id === id);
  return up(up(up(regionId)?.up)?.up);
}

/** who a position with no parent position reports to */
export function zoneManagerLabel(geo: GeoItem[], regionId: string): string {
  const m = employee(geo.find(g => g.id === regionId)?.mgr ?? zoneOf(geo, regionId)?.mgr);
  return m ? `${m.desg} ${m.name}` : 'ZM / SM / DM';
}
