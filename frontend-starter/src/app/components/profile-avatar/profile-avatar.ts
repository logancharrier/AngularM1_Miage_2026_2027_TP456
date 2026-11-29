import { Component, input, signal } from '@angular/core';

@Component({
  selector: 'app-profile-avatar',
  templateUrl: './profile-avatar.html',
  styleUrl: './profile-avatar.css',
})
export class ProfileAvatarComponent {
  readonly name = input.required<string>();
  readonly url = input<string | null>();
  readonly failedUrl = signal<string | null>(null);
}
