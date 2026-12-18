import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoaderComponent } from './core/components/loader/loader.component';
import { ToasterComponent } from './shared/components/toasts/toaster.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToasterComponent, LoaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('hire-bridge');
}
