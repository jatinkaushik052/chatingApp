import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

/* PrimeNG Modules */
import { AvatarModule } from 'primeng/avatar';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { ListboxModule } from 'primeng/listbox';
import { BadgeModule } from 'primeng/badge';
import { ScrollPanelModule } from 'primeng/scrollpanel';
import { TooltipModule } from 'primeng/tooltip';

import { DialogModule } from 'primeng/dialog';
@NgModule({
  imports: [
    CommonModule,

    /* PrimeNG */
    AvatarModule,
    ButtonModule,
    InputTextModule,
    ListboxModule,
    BadgeModule,
    ScrollPanelModule,
    TooltipModule,
    DialogModule
  ],
  exports: [
    /* Re-export so other modules can use them */
    AvatarModule,
    ButtonModule,
    InputTextModule,
    ListboxModule,
    BadgeModule,
    ScrollPanelModule,
    TooltipModule,
    DialogModule
  ]
})
export class PrimengModule { }
