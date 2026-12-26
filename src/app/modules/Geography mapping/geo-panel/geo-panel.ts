import { LowerCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, input, output, signal, viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CoreService } from '../../../core/services/core.services';
import { AppSelect, SelectOption } from '../../../shared/components/select/select';
import { OcField } from '../../../shared/components/oc-field/oc-field';
import { Offcanvas } from '../../../shared/components/offcanvas/offcanvas';
import { OC_ICON as ICON } from '../../../shared/components/offcanvas/oc-icons';
import {
  CODE_PATTERN, CODE_PATTERN_MSG, ServerErrors, clearOnEdit, focusFirstInvalid, notBlank, reportError,
} from '../../../shared/forms/form-errors';
import { DigitsInput } from '../../../shared/forms/digits-input';
import { BossMap, EMPLOYEES, OrgEmployee, ZONE_MANAGER_DESGS, bossOf, chainOf, employee, zoneOf } from '../../Org hierarchy/org-hierarchy';
import { DashboardService, GeoItem } from '../../dashboard/dashboard.service';
import { GEO_LABEL, GEO_PARENT, GeoType, GeographyService, HqRow } from '../geography.service';

/** What the list asks the panel to open: add (no id) or edit (id) a record of `type`. */
export interface GeoPanelState { type: GeoType; id?: string; }

const blankRow = (): HqRow => ({ code: '', name: '', sap: '', desc: '', ptse: '' });

@Component({
  selector: 'app-geo-panel',
  imports: [DigitsInput, ReactiveFormsModule, Offcanvas, OcField, LowerCasePipe, AppSelect],
  templateUrl: './geo-panel.html',
  styleUrl: './geo-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeoPanel implements OnInit {
  readonly svc = inject(GeographyService);
  readonly store = inject(DashboardService);
  private readonly core = inject(CoreService);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = input.required<GeoPanelState>();
  /** Fires once the panel has finished sliding out. */
  readonly closed = output<void>();
  /** Fires after a successful save, with the type that was saved. */
  readonly saved = output<GeoType>();
  /** Asks the list to open the panel for another type (e.g. "add a Zone first"). */
  readonly switchTo = output<GeoType>();

  private readonly canvas = viewChild.required(Offcanvas);

  readonly icon = ICON;
  readonly label = GEO_LABEL;
  readonly codeMsg = CODE_PATTERN_MSG;

  type: GeoType = 'zone';
  parentType: GeoType | '' = '';
  existing?: GeoItem;
  missing = false;

  /** Errors from the service (duplicate code, limit reached…). Row errors use the key `row.field`. */
  readonly server = new ServerErrors();
  readonly submitted = signal(false);
  readonly rows = signal<HqRow[]>([blankRow()]);

  readonly form = this.fb.group({
    up: this.fb.nonNullable.control(''),
    mgr: this.fb.nonNullable.control(''),
    code: this.fb.nonNullable.control('', [notBlank, Validators.pattern(CODE_PATTERN)]),
    name: this.fb.nonNullable.control('', notBlank),
    desc: this.fb.nonNullable.control(''),
    sap: this.fb.nonNullable.control(''),
    rm: this.fb.control<number | null>(null, Validators.min(0)),
    am: this.fb.control<number | null>(null, Validators.min(0)),
    ptse: this.fb.control<number | null>(null),
  });

  readonly levels = [{ key: 'rm', name: 'RM' }, { key: 'am', name: 'AM' }] as const;

  /** live preview of the reporting chain this region will have */
  chainPreview(): string[] {
    const v = this.form.getRawValue();
    return [
      v.rm !== 0 && 'RM', v.am !== 0 && 'AM', 'PTSE / TSE',
    ].filter((x): x is string => !!x);
  }

  ngOnInit() {
    const s = this.state();
    this.existing = this.svc.get(s.id);
    this.missing = !!s.id && !this.existing;
    this.type = this.existing?.type ?? s.type;
    this.parentType = GEO_PARENT[this.type];

    const c = this.form.controls;
    if (this.parentType) c.up.setValidators(notBlank);
    if (this.type === 'region') c.mgr.setValidators(notBlank);
    if (this.bulk) { c.code.clearValidators(); c.name.clearValidators(); } // bulk rows are checked in validateRows()

    const e = this.existing;
    this.form.patchValue({
      up: e?.up ?? (this.parents().length === 1 ? this.parents()[0].id : ''), mgr: e?.mgr ?? (e && this.type === 'region' ? zoneOf(this.store.data().geo, e.id)?.mgr ?? '' : ''),
      code: e?.code ?? '', name: e?.name ?? '', desc: e?.desc ?? '', sap: e?.sap ?? '',
      rm: e?.rm ?? null, am: e?.am ?? null, ptse: e && this.type === 'hq' ? this.svc.staffCount(e.id) : null,
    });
    clearOnEdit(this.form, this.server, this.destroyRef);
  }

  /** existing people only; the list is searchable by name, code or designation */
  readonly managerOptions: SelectOption[] = EMPLOYEES.filter(e => ZONE_MANAGER_DESGS.includes(e.desg))
    .map(e => ({ value: e.id, label: e.name, sub: `${e.desg} · ${e.id}` }));

  /** reporting edits made here; written to the store only when the zone is saved */
  readonly pending = signal<BossMap>({});
  /** employee whose manager is being edited ('' = none) */
  readonly editingId = signal('');

  private reporting(): BossMap { return { ...this.store.data().boss, ...this.pending() }; }

  /** higher levels only: MD -> VP -> (SM) -> chosen manager */
  hierarchy(): OrgEmployee[] { return chainOf(this.form.controls.mgr.value, this.reporting()); }

  bossId(id: string): string { return bossOf(id, this.reporting()); }

  isChanged(id: string): boolean {
    return id in this.pending() && this.pending()[id] !== bossOf(id, this.store.data().boss);
  }

  hasChanges(): boolean { return Object.keys(this.pending()).some(id => this.isChanged(id)); }

  initials(name: string): string { return name.split(' ').map(w => w[0]).slice(0, 2).join(''); }

  /** anyone except the person and the people already below them */
  bossOptions(id: string): SelectOption[] {
    const map = this.reporting();
    return EMPLOYEES.filter(e => !chainOf(e.id, map).some(x => x.id === id))
      .map(e => ({ value: e.id, label: e.name, sub: `${e.desg} · ${e.id}` }));
  }

  toggleEdit(id: string) { this.editingId.update(x => (x === id ? '' : id)); }

  changeBoss(id: string, boss: string) {
    this.pending.update(m => ({ ...m, [id]: boss }));
    this.editingId.set('');
  }

  resetHierarchy() {
    this.pending.set({});
    this.editingId.set('');
  }

  get editing() { return !!this.existing; }

  /** HQs are added in bulk; every other type (and any edit) is a single record. */
  get bulk() { return this.type === 'hq' && !this.editing; }

  get heading() { return `${this.editing ? 'Edit' : 'Add'} ${this.label[this.type]}${this.bulk ? 's' : ''}`; }

  get action() {
    return this.editing ? `Update ${this.label[this.type]}` : this.bulk ? 'Save HQs' : `Create ${this.label[this.type]}`;
  }

  parentOptions(): SelectOption[] { return this.parents().map(p => ({ value: p.id, label: p.name, sub: p.code })); }

  parents(): GeoItem[] { return this.parentType ? this.svc.list(this.parentType) : []; }

  /** "West › Maharashtra" under the current record (read-only block in edit mode). */
  get currentPath() { return this.existing ? this.svc.path(this.existing) : ''; }

  setRow(i: number, field: keyof HqRow, value: string) {
    this.rows.update(r => r.map((x, idx) => (idx === i ? { ...x, [field]: value } : x)));
    this.server.clear(`${i}.${field}`);
  }

  addRow() {
    this.rows.update(r => [...r, blankRow()]);
  }

  removeRow(i: number) {
    this.rows.update(r => (r.length > 1 ? r.filter((_, idx) => idx !== i) : [blankRow()]));
    this.server.clear();
  }

  close() { this.canvas().close(); }

  /** Check the bulk rows; every problem is shown under its own input. */
  private validateRows(): boolean {
    const filled = this.rows().map((r, i) => ({ r, i })).filter(({ r }) => r.code.trim() || r.name.trim() || r.sap.trim() || r.desc.trim());
    if (!filled.length) { this.server.set('0.code', 'Enter at least one HQ'); return false; }

    let ok = true;
    for (const { r, i } of filled) {
      if (!r.code.trim()) { this.server.set(`${i}.code`, 'Code is required'); ok = false; }
      else if (!CODE_PATTERN.test(r.code)) { this.server.set(`${i}.code`, CODE_PATTERN_MSG); ok = false; }
      if (!r.name.trim()) { this.server.set(`${i}.name`, 'Name is required'); ok = false; }
    }
    return ok;
  }

  submit() {
    this.submitted.set(true);
    const rowsOk = !this.bulk || this.validateRows();
    if (this.form.invalid || !rowsOk) { focusFirstInvalid(this.host.nativeElement); return; }

    const v = this.form.getRawValue();
    const err = this.bulk
      ? this.svc.saveHqs(v.up, this.rows())
      : this.svc.save({
        id: this.existing?.id, type: this.type, ...v, ptse: Number(v.ptse ?? 0),
        bosses: this.pending(),
      });

    if (err) {
      reportError(err, this.server, this.core, this.host, err.row !== undefined ? `${err.row}.${err.field}` : err.field);
      return;
    }
    this.saved.emit(this.type);
    this.close();
  }
}
