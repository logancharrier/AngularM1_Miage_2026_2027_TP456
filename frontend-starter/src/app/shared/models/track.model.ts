/** Audio track metadata returned by the API. */
export interface Track {
  id: string;
  title: string;
  artist?: string;
  description?: string;
  tags?: string[];
  publishedVersionId?: string | null;
  publishedAt?: string | null;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}
