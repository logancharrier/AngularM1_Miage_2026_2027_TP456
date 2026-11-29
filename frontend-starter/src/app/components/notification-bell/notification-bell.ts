import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Notice } from '../../shared/models/workshop.model';
import { noticeLabel, NotificationsService } from '../../shared/services/notifications.service';

@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe, RouterLink],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.css',
})
export class NotificationBellComponent {
  readonly notices = inject(NotificationsService);
  readonly label = noticeLabel;

  openNotice(notice: Notice, menu: HTMLDetailsElement): void {
    if (!notice.readAt) this.notices.mark(notice.id);
    menu.open = false;
  }
}
