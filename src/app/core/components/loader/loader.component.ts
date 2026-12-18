import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SpinnerService } from '../../services/spinner.service';

/** Full-screen blurred loader. Mounted once in `app.html`; driven by `SpinnerService`. */
@Component({
  selector: 'app-loader',
  templateUrl: './loader.component.html',
  styleUrl: './loader.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoaderComponent {
  readonly spinner = inject(SpinnerService);
}
