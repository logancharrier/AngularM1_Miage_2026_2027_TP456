import { Routes } from '@angular/router';
import { authGuard } from './shared/guards/auth.guard';
import { LoginPageComponent } from './components/login-page/login-page';
import { ProfilePageComponent } from './components/profile-page/profile-page';
import { RegisterPageComponent } from './components/register-page/register-page';
import { TracksPageComponent } from './components/tracks-page/tracks-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'decouvrir' },
  { path: 'decouvrir', title: 'Découvrir · TP4', loadComponent: () => import('./components/discovery-page/discovery-page').then(module => module.DiscoveryPageComponent) },
  { path: 'decouvrir/:id', title: 'Écouter · TP4', data: { public: true }, loadComponent: () => import('./components/studio-page/studio-page').then(module => module.StudioPageComponent) },
  { path: 'artistes/:id', title: 'Artiste · TP4', loadComponent: () => import('./components/artist-page/artist-page').then(module => module.ArtistPageComponent) },
  { path: 'tracks/:id', title: 'Maquette · TP4', canActivate: [authGuard], loadComponent: () => import('./components/studio-page/studio-page').then(module => module.StudioPageComponent) },
  { path: 'amis', title: 'Amis · TP4', canActivate: [authGuard], loadComponent: () => import('./components/social-page/social-page').then(module => module.SocialPageComponent) },
  { path: 'partages', title: 'Partagés avec moi · TP4', canActivate: [authGuard], loadComponent: () => import('./components/inbox-page/inbox-page').then(module => module.InboxPageComponent) },
  { path: 'notifications', title: 'Notifications · TP4', canActivate: [authGuard], data: { notifications: true }, loadComponent: () => import('./components/inbox-page/inbox-page').then(module => module.InboxPageComponent) },
  { path: 'login', title: 'Connexion · TP4', component: LoginPageComponent },
  { path: 'register', title: 'Inscription · TP4', component: RegisterPageComponent },
  { path: 'profile', title: 'Profil · TP4', component: ProfilePageComponent, canActivate: [authGuard] },
  { path: 'tracks', title: 'Mes maquettes · TP4', component: TracksPageComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: 'decouvrir' },
];
