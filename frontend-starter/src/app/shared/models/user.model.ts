/** Public user data returned by the API. */
export interface User {
  id: string;
  name: string;
  pseudo?: string;
  bio?: string;
  hasPhoto?: boolean;
  email: string;
  createdAt: string;
}
