import { Track } from './track.model';
import { Page } from './page.model';

export interface Person { id: string; name: string; pseudo?: string; bio?: string; photoUrl?: string }
export interface Version {
  id: string;
  number: number;
  note: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}
export interface PublishedTrack {
  id: string;
  title: string;
  artist: string;
  description: string;
  tags: string[];
  publishedAt: string;
  version: Version;
  author?: Person | null;
}
export interface ArtistProfile { artist: Person; tracks: Page<PublishedTrack> }
export interface StudioTrack extends Track {
  canManage: boolean;
  message?: string;
  versions: Version[];
  shares: { person: Person; message: string; createdAt: string }[];
}
export interface SharedTrack {
  id: string;
  title: string;
  artist: string;
  tags: string[];
  author: Person;
  message: string;
  sharedAt: string;
  latestVersion: number;
  hasNewVersion: boolean;
}
export interface Friendship { id: string; status: 'pending' | 'accepted'; outgoing: boolean; person: Person }
export interface Review {
  id: string;
  parentId: string | null;
  text: string;
  second: number | null;
  author: Person | null;
  resolved: boolean;
  deleted: boolean;
  createdAt: string;
  edited: boolean;
}
export interface Notice {
  id: string;
  kind: 'invite' | 'accepted' | 'share' | 'version' | 'review' | 'reply';
  trackId: string | null;
  actorName?: string;
  readAt: string | null;
  createdAt: string;
}
