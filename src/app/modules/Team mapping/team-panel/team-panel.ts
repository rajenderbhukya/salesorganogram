import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, input, output, signal, viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { CoreService } from '../../../core/services/core.services';
import { AppSelect, SelectOption } from '../../../shared/components/select/select';
import { OcField } from '../../../shared/components/oc-field/oc-field';
import { Offcanvas } from '../../../shared/components/offcanvas/offcanvas';
import { OC_ICON } from '../../../shared/components/offcanvas/oc-icons';
import { ServerErrors, clearOnEdit, focusFirstInvalid, notBlank, reportError } from '../../../shared/forms/form-errors';
import { PositionItem } from '../../dashboard/dashboard.service';
import { PositionService } from '../../Position mapping/position.service';
import { CHARGES, TeamService } from '../team.service';

/** Which position to assign / replace an employee on. */
export interface TeamPanelState { positionId: string; }

@Component({
  selector: 'app-team-panel',
  imports: [ReactiveFormsModule, Offcanvas, OcField, AppSelect],
  templateUrl: './team-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPanel implements OnInit {
  readonly team = inject(TeamService);
  readonly pos = inject(PositionService);
  private readonly core = inject(CoreService);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = input.required<TeamPanelState>();
  readonly closed = output<void>();
  private readonly canvas = viewChild.required(Offcanvas);

  readonly icon = OC_ICON;
  readonly charges = CHARGES;
  readonly people = this.team.people();
  readonly pickOptions: SelectOption[] = [
    { value: '', label: 'New person', sub: 'Add someone who is not in the team yet', tone: 'blue', icon: OC_ICON.plus },
    ...this.people.map(p => ({ value: p.emp, label: `${p.emp} · ${p.name}` })),
  ];
  readonly chargeOptions: SelectOption[] = this.charges.map(c => ({ value: c, label: c, tone: c === 'Regular' ? 'green' as const : 'amber' as const }));

  readonly server = new ServerErrors();
  readonly submitted = signal(false);

  position?: PositionItem;

  readonly form = this.fb.nonNullable.group({
    pick: '',
    emp: ['', notBlank],
    name: ['', notBlank],
    charge: 'Regular',
    from: [new Date().toLocaleDateString('en-CA'), notBlank],
  });

  ngOnInit() {
    this.position = this.pos.position(this.state().positionId);
    clearOnEdit(this.form, this.server, this.destroyRef);
  }

  get mappingDone() { return !!this.position && this.pos.progress(this.position.region).done; }
  get editing() { return !!this.position?.emp; }
  get heading() { return this.editing ? 'Replace employee' : 'Assign employee'; }
  reportsTo() { return this.pos.position(this.position?.parent)?.code ?? this.pos.zoneManager(this.position?.region ?? ''); }

  /** picking an existing person fills the code, name and a sensible charge type */
  onPick(emp: string) {
    const x = this.people.find(p => p.emp === emp);
    const additional = !!x && !!this.position && !!this.team.otherRegular(x.emp, this.position.id);
    this.form.patchValue({ emp: x?.emp ?? '', name: x?.name ?? '', charge: additional ? 'Additional charge' : 'Regular' });
  }

  close() { this.canvas().close(); }

  submit() {
    if (!this.position || !this.mappingDone) return;
    this.submitted.set(true);
    if (this.form.invalid) { focusFirstInvalid(this.host.nativeElement); return; }

    const { emp, name, charge, from } = this.form.getRawValue();
    const err = this.team.assign(this.position.id, { emp, name, charge, from });
    if (err) { reportError(err, this.server, this.core, this.host); return; }
    this.close();
  }
}
