import { Routes } from '@angular/router';
import { Login } from './login/login';

export const routes: Routes = [
  { path: 'login', component: Login },
  {
    path:'chat',
     loadChildren: () =>
      import('./chat/chat-module').then(m => m.ChatModule)
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' }
];
