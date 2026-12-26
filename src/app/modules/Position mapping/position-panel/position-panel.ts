import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, output, signal, viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CoreService } from '../../../core/services/core.services';
import { AppSelect, SelectOption } from '../../../shared/components/select/select';
import { OcField } from '../../../shared/components/oc-field/oc-field';
import { Offcanvas } from '../../../shared/components/offcanvas/offcanvas';
import { OC_ICON } from '../../../shared/components/offcanvas/oc-icons';
import {
  CODE_PATTERN, CODE_PATTERN_MSG, ServerErrors, clearOnEdit, focusFirstInvalid, notBlank, reportError,
} from '../../../shared/forms/form-errors';
import { levelName } from '../../Org hierarchy/org-hierarchy';
import { PositionItem } from '../../dashboard/dashboard.service';
import { DESIGNATIONS, PositionService } from '../position.service';

/**
 * What the list asks the panel to open.
 * Edit: `{ id }`. Add RM: `{ level: 'RM', region }`. Add AM: `{ level: 'AM', region, parent }`.
 * PTSE / TSE positions can only be edited here (they are created with the HQ).
 */
export interface PositionPanelState { id?: string; level?: string; region?: string; parent?: string; hq?: string; senior?: boolean; }

@Component({
  selector: 'app-position-panel',
  imports: [ReactiveFormsModule, Offcanvas, OcField, AppSelect],
  templateUrl: './position-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PositionPanel implements OnInit {
  readonly svc = inject(PositionService);
  private readonly core = inject(CoreService);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = input.required<PositionPanelState>();
  readonly closed = output<void>();
  private readonly canvas = viewChild.required(Offcanvas);

  readonly icon = OC_ICON;
  readonly designations = DESIGNATIONS;
  readonly designationOptions: SelectOption[] = DESIGNATIONS.map(d => ({ value: d, label: d, tone: 'blue' }));
  readonly codeMsg = CODE_PATTERN_MSG;

  existing?: PositionItem;
  editing = false;
  region = '';
  parent = '';
  hq = '';
  /** ticked PTSE positions of this RM / AM */
  readonly links = signal<string[]>([]);
  /** Sr. RM / Sr. AM: '' = not answered yet */
  readonly team = signal('');
  readonly subs = signal<string[]>([]);
  /** Sr. RM: ticked regions (its own is always included) */
  readonly regionsPicked = signal<string[]>([]);
  readonly teamOptions: SelectOption[] = [{ value: 'Y', label: 'Yes' }, { value: 'N', label: 'No' }];
  invalidContext = false;

  readonly level = signal('RM');

  readonly server = new ServerErrors();
  readonly submitted = signal(false);

  readonly form = this.fb.nonNullable.group({
    code: ['', Validators.pattern(CODE_PATTERN)],
    title: '',
    sub: '',
    phq: '',
    senior: 'STD',
    boss: '',
  });

  /** senior or plain: always offered; both count towards the region's RM / AM limit */
  roleOptions(): SelectOption[] {
    const boss = this.svc.position(this.parent);
    const underSenior = !this.existing && !!boss?.senior && boss.level === this.level();
    return [{ value: 'STD', label: this.level() }, ...(underSenior ? [] : [{ value: 'SR', label: `SR. ${this.level()}` }])];
  }

  ngOnInit() {
    const s = this.state();
    this.existing = this.svc.position(s.id);
    this.editing = !!this.existing;

    this.region = this.existing?.region ?? s.region ?? this.svc.activeRegion();
    this.parent = this.existing?.parent ?? s.parent ?? '';
    this.hq = this.existing?.hq ?? '';
    this.level.set(this.existing?.level ?? s.level ?? 'RM');
    this.invalidContext = (!!s.id && !this.existing) || !this.svc.region(this.region)
      || (this.staff && !this.existing);

    const me = this.existing;
    if (me?.senior) {
      const scope = me.level === 'RM' ? this.svc.stateRegions(this.region).map(r => r.id) : [this.region];
      const linked = this.svc.juniors(me.level, scope).filter(p => p.parent === me.id);
      const mine = linked.map(p => p.id);
      this.subs.set(mine);
      this.regionsPicked.set(me.regions ?? linked.map(p => p.region));
      this.team.set(me.team ?? mine.length > 0 ? 'Y' : 'N');
    }

    const c = this.form.controls;
    if (this.isRm) c.title.setValidators(notBlank);
    if (this.isRm || this.isAm) c.phq.setValidators(notBlank);

    this.links.set(this.svc.staffOf(this.region).filter(p => !!this.existing && p.parent === this.existing.id).map(p => p.id));
    this.form.patchValue({
      code: this.existing?.code ?? '', title: this.existing?.title ?? '', sub: this.existing?.sub ?? '',
      phq: this.existing?.phq ?? '',
      senior: (this.existing ? this.existing.senior : s.senior) ? 'SR' : 'STD', boss: this.staff ? '' : this.parent,
    });
    const roles = this.staff ? [] : this.roleOptions();
    if (roles.length && !roles.some(o => o.value === c.senior.value)) c.senior.setValue(roles[0].value as string);
    clearOnEdit(this.form, this.server, this.destroyRef);
  }

  get isRm() { return this.level() === 'RM'; }
  get isAm() { return this.level() === 'AM'; }
  get staff() { return !this.isRm && !this.isAm; }

  roleName() { return this.staff ? 'PTSE / TSE position' : `${this.isSenior ? 'Sr. ' : ''}${this.level()} position`; }
  hint() {
    const level = !this.staff && this.isSenior ? `SR_${this.level()}` : this.level();
    return this.svc.nextCode(level, this.region);
  }

  /** staff edit: any AM / RM of the region, or not linked */
  staffBossOptions(): SelectOption[] {
    return [{ value: '', label: 'Not linked' }, ...this.svc.data().pos
      .filter(p => p.region === this.region && (p.level === 'AM' || p.level === 'RM'))
      .map(p => ({ value: p.id, label: `${levelName(p)} ${p.code}`, sub: p.name || 'Vacant' }))];
  }

  setParent(id: string) { this.parent = id; this.server.clear('form'); }

  /** tick list of the region's PTSE positions; ones linked elsewhere are disabled */
  checks() {
    return this.svc.staffOf(this.region).map(p => {
      const boss = p.parent && p.parent !== this.existing?.id ? this.svc.position(p.parent) : undefined;
      return {
        id: p.id, off: !!boss, on: !boss && this.links().includes(p.id),
        text: `${p.code} · ${this.svc.geoName(p.hq)}${p.name ? ' · ' + p.name : ''}${boss ? ' → ' + boss.code : ''}`,
      };
    });
  }

  get heading() { return `${this.editing ? 'Edit' : 'Add'} ${this.roleName()}`; }
  get action() { return this.editing ? 'Update position' : 'Create position'; }

  regionName() { return this.svc.geoName(this.region); }
  reportsTo() {
    const boss = this.svc.position(this.parent);
    return boss ? `${levelName(boss)} ${boss.code}` : this.svc.zoneManager(this.region);
  }

  get isSenior() { return this.form.controls.senior.value === 'SR'; }

  amBossOptions(): SelectOption[] {
    return [
      ...(this.svc.noRmLevel(this.region) ? [{ value: '', label: this.svc.zoneManager(this.region), sub: 'Direct' }] : []),
      ...this.svc.amBosses(this.region, this.isSenior).filter(p => p.id !== this.existing?.id)
        .map(p => ({ value: p.id, label: `${levelName(p)} ${p.code}`, sub: p.name || 'Vacant' })),
    ];
  }

  /** an RM reports to the zone manager directly, or through a Sr. RM */
  bossOptions(): SelectOption[] {
    return [
      { value: '', label: this.svc.zoneManager(this.region), sub: 'Direct' },
      ...this.svc.seniorRms(this.region, this.existing?.id).map(p => ({
        value: p.id, label: `SR. RM ${p.code}`, sub: p.name || 'Vacant',
      })),
    ];
  }
  hqName() { return this.svc.geoName(this.hq); }

  /** primary HQ choices: any HQ for RM, only free HQs for AM */
  primaryChoices(): SelectOption[] { return this.primaryOptions().map(h => ({ value: h.id, label: h.name })); }

  primaryOptions() {
    return this.svc.hqsOf(this.region);
  }

  toggle(id: string, on: boolean) {
    this.links.update(l => (on ? [...new Set([...l, id])] : l.filter(x => x !== id)));
    this.server.clear('others');
  }

  setTeam(v: string) { this.team.set(v); this.server.clear('team'); }

  private pickedRegions(): string[] { return this.isRm ? [...new Set([this.region, ...this.regionsPicked()])] : [this.region]; }

  regionChecks() {
    const on = this.pickedRegions();
    return this.svc.stateRegions(this.region).map(r => ({ id: r.id, text: r.name, on: on.includes(r.id), forced: r.id === this.region }));
  }

  toggleRegion(id: string, on: boolean) { this.regionsPicked.update(l => (on ? [...new Set([...l, id])] : l.filter(x => x !== id))); }

  subChecks() {
    return this.svc.juniors(this.level(), this.pickedRegions()).filter(p => p.id !== this.existing?.id).map(p => {
      const boss = this.svc.position(p.parent);
      const off = !!boss?.senior && boss.level === p.level && boss.id !== this.existing?.id;
      const where = p.region !== this.region ? ' · ' + this.svc.geoName(p.region) : '';
      return { id: p.id, off, on: !off && this.subs().includes(p.id), text: `${p.code}${where}${p.name ? ' · ' + p.name : ''}${off ? ' → ' + boss!.code : ''}` };
    });
  }

  toggleSub(id: string, on: boolean) { this.subs.update(l => (on ? [...new Set([...l, id])] : l.filter(x => x !== id))); }

  close() { this.canvas().close(); }

  submit() {
    this.submitted.set(true);
    if (this.form.invalid) { focusFirstInvalid(this.host.nativeElement); return; }

    const v = this.form.getRawValue();
    if (!this.staff && v.senior === 'SR' && !this.team()) { this.server.set('team', 'Choose Yes or No'); return; }
    const err = this.svc.save({
      id: this.existing?.id, region: this.region, level: this.level(), code: v.code, parent: this.staff ? this.parent : v.boss,
      senior: v.senior === 'SR',
      title: v.title, sub: v.sub, phq: v.phq, links: this.links(), team: this.team() === 'Y', subs: this.subChecks().filter(c => c.on).map(c => c.id), regions: this.pickedRegions(),
    });
    if (err) { reportError(err, this.server, this.core, this.host); return; }
    this.close();
  }
}
