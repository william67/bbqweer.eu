import { RouterOutlet } from '@angular/router';
import { Component } from '@angular/core';

@Component({
    imports: [RouterOutlet],
    selector: 'app-root',
    template: '<router-outlet></router-outlet>',
})
export class App {}
