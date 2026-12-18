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
 * Add PTSE / TSE: `{ level: 'PTSE', region, parent, hq }`.
 */
export interface PositionPanelState { id?: string; level?: string; region?: string; parent?: string; hq?: string; }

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
  invalidContext = false;

  readonly level = signal('RM');
  readonly others = signal<string[]>([]);

  readonly server = new ServerErrors();
  readonly submitted = signal(false);

  readonly form = this.fb.nonNullable.group({
    code: ['', Validators.pattern(CODE_PATTERN)],
    title: '',
    sub: '',
    phq: '',
    senior: 'RM',
    boss: '',
  });

  readonly rmRoleOptions: SelectOption[] = [
    { value: 'RM', label: 'RM' },
    { value: 'SR', label: 'SR. RM (promoted)' },
  ];

  ngOnInit() {
    const s = this.state();
    this.existing = this.svc.position(s.id);
    this.editing = !!this.existing;

    this.region = this.existing?.region ?? s.region ?? this.svc.activeRegion();
    this.parent = this.existing?.parent ?? s.parent ?? '';
    this.hq = this.existing?.hq ?? s.hq ?? '';
    this.level.set(this.existing?.level ?? s.level ?? 'RM');
    const am = this.svc.amOwning(this.hq);
    if (!this.existing && this.staff && am) {
      this.parent = this.svc.region(this.hq)?.reportsTo === 'RM' ? am.parent ?? am.id : am.id;
    }

    this.invalidContext = (!!s.id && !this.existing) || !this.svc.region(this.region)
      || (!this.isRm && !this.svc.position(this.parent)) || (this.staff && !this.hq);

    const c = this.form.controls;
    if (this.isRm) c.title.setValidators(notBlank);
    if (this.isRm || this.isAm) c.phq.setValidators(notBlank);

    this.others.set(this.existing?.hqs ?? []);
    this.form.patchValue({
      code: this.existing?.code ?? '', title: this.existing?.title ?? '', sub: this.existing?.sub ?? '',
      phq: this.existing?.phq ?? '',
      senior: this.existing?.senior ? 'SR' : 'RM', boss: this.isRm ? this.parent : '',
    });
    clearOnEdit(this.form, this.server, this.destroyRef);
  }

  get isRm() { return this.level() === 'RM'; }
  get isAm() { return this.level() === 'AM'; }
  get staff() { return !this.isRm && !this.isAm; }

  readonly roleName = computed(() => (this.level() === 'RM' ? 'RM position' : this.level() === 'AM' ? 'AM position' : 'PTSE / TSE position'));
  readonly hint = computed(() => this.svc.nextCode(this.level(), this.region, this.staff ? this.hq : undefined));

  get heading() { return `${this.editing ? 'Edit' : 'Add'} ${this.roleName()}`; }
  get action() { return this.editing ? 'Update position' : 'Create position'; }

  regionName() { return this.svc.geoName(this.region); }
  reportsTo() {
    const boss = this.svc.position(this.parent);
    return boss ? `${levelName(boss)} ${boss.code}` : this.svc.zoneManager(this.region);
  }

  get isSenior() { return this.form.controls.senior.value === 'SR'; }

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
    return (this.isRm ? this.svc.hqsOf(this.region) : this.svc.amHqsOf(this.region)).filter(h => this.isRm || !this.svc.amOwning(h.id, this.existing?.id));
  }

  /** "other HQs" ticks for an AM; the primary HQ is always on */
  checks() {
    const phq = this.form.controls.phq.value;
    return this.svc.amHqsOf(this.region).map(h => {
      const owner = this.svc.amOwning(h.id, this.existing?.id);
      const forced = h.id === phq;
      return { id: h.id, text: h.name + (owner ? ' → ' + owner.code : ''), off: !!owner, forced, on: forced || (!owner && this.others().includes(h.id)) };
    });
  }

  toggle(id: string, on: boolean) {
    this.others.update(l => (on ? [...new Set([...l, id])] : l.filter(x => x !== id)));
    this.server.clear('others');
  }

  close() { this.canvas().close(); }

  submit() {
    this.submitted.set(true);
    if (this.form.invalid) { focusFirstInvalid(this.host.nativeElement); return; }

    const v = this.form.getRawValue();
    const err = this.svc.save({
      id: this.existing?.id, region: this.region, level: this.level(), code: v.code, parent: this.isRm ? v.boss : this.parent,
      senior: v.senior === 'SR',
      title: v.title, sub: v.sub, phq: v.phq, hq: this.hq, hqs: this.others(),
    });
    if (err) { reportError(err, this.server, this.core, this.host); return; }
    this.close();
  }
}
