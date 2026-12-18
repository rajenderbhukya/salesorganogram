import { Injectable, inject } from '@angular/core';
import { FieldError } from '../../core/modals/field-error';
import { CoreService } from '../../core/services/core.services';
import { DashboardService, LogItem, PositionItem } from '../dashboard/dashboard.service';

export const CHARGES = ['Regular', 'Acting', 'Additional charge'];

export interface Assignment { emp: string; name: string; charge: string; from: string; }

const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

@Injectable({ providedIn: 'root' })
export class TeamService {
  private readonly store = inject(DashboardService);
  private readonly core = inject(CoreService);

  /** distinct employees already placed somewhere (for the "pick existing person" list) */
  people(): { emp: string; name: string }[] {
    const m = new Map<string, { emp: string; name: string }>();
    this.store.data().pos.forEach(p => { if (p.emp) m.set(p.emp.toUpperCase(), { emp: p.emp, name: p.name }); });
    return [...m.values()].sort((a, b) => a.emp.localeCompare(b.emp));
  }

  /** the position where this person holds a Regular charge (other than `exceptId`) */
  otherRegular(emp: string, exceptId: string): PositionItem | undefined {
    return this.store.data().pos.find(x => x.id !== exceptId && x.emp && same(x.emp, emp) && x.charge === 'Regular');
  }

  history(): LogItem[] {
    return this.store.data().log.filter(l => l.div === this.store.division());
  }

  private log(db: { log: LogItem[] }, p: PositionItem, action: string, emp: string, name: string, charge: string, date: string) {
    db.log.unshift({ div: p.div, code: p.code, action, emp, name, charge, date });
  }

  assign(posId: string, a: Assignment): FieldError | null {
    const p = this.store.data().pos.find(x => x.id === posId);
    if (!p) return { field: 'form', message: 'Position not found.' };
    const emp = a.emp.trim().toUpperCase();
    const date = a.from || new Date().toLocaleDateString('en-CA');
    let charge = a.charge;
    if (!emp) return { field: 'emp', message: 'Employee code is required' };

    const known = this.people().find(x => same(x.emp, emp));
    const name = a.name.trim() || known?.name || '';
    if (!name) return { field: 'name', message: 'Display name is required' };
    if (p.emp && same(p.emp, emp) && charge === p.charge) return { field: 'emp', message: 'This person already holds this position' };

    // a second Regular charge for the same person becomes an additional charge
    if (this.otherRegular(emp, posId) && charge === 'Regular') charge = 'Additional charge';

    this.store.commit(db => {
      const t = db.pos.find(x => x.id === posId)!;
      if (t.emp && !same(t.emp, emp)) this.log(db, t, 'Replaced (out)', t.emp, t.name, t.charge, date);
      this.log(db, t, 'Assigned', emp, name, charge, date);
      Object.assign(t, { emp, name, charge, from: date });
    });
    this.core.success(`${emp} ${name} assigned to ${p.code}`);
    return null;
  }

  vacate(posId: string): void {
    const p = this.store.data().pos.find(x => x.id === posId);
    if (!p?.emp) return;
    this.store.commit(db => {
      const t = db.pos.find(x => x.id === posId)!;
      this.log(db, t, 'Removed', t.emp, t.name, t.charge, new Date().toLocaleDateString('en-CA'));
      Object.assign(t, { emp: '', name: '', charge: 'Regular', from: '' });
    });
    this.core.success(`${p.code} is now vacant`);
  }
}
