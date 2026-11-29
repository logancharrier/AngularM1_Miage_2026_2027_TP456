# Contrat HTTP

Les chemins ci-dessous commencent par `/api`. Les routes privées attendent
`Authorization: Bearer <token>`. Les routes publiques fonctionnent sans compte.
Les réponses JSON d’erreur exposent `message`. Les codes habituels sont `400`
pour un champ invalide, `401` pour une session manquante ou expirée, `404` pour
une ressource indisponible ou non autorisée et `409` pour un conflit.

## Comptes et catalogue

| Méthode et chemin | Accès et entrée | Succès |
|---|---|---|
| GET `/health` | Public | `200 {status}` |
| POST `/auth/register` | Public. JSON `name,email,password` | `201 {token,user}` |
| POST `/auth/login` | Public. JSON `email,password` | `200 {token,user}` |
| GET `/users/me` | Session | `200 User`, avec `hasPhoto` |
| GET `/users/me/photo` | Session. Photo du compte connecté | `200` image ou `404` |
| PUT `/users/me/photo` | Session. Multipart `photo` (JPG, PNG ou WebP, 2 Mio max) | `200 User` |
| DELETE `/users/me/photo` | Session | `200 User` |
| PUT `/users/me` | Session. JSON `name` obligatoire. `pseudo` et `bio` facultatifs | `200 User` |
| GET `/catalogue` | Public. `q`, `tag`, `page`, `limit` | `200 Page<Publication>`, du plus récent au plus ancien |
| GET `/catalogue/:id` | Public | `200 Publication` |
| GET `/artists/:id` | Public pour un compte ayant publié au moins une version. `page`, `limit` | `200 {artist,tracks: Page<Publication>}` |
| GET `/artists/:id/photo` | Public si le compte a publié au moins une version et possède une photo | `200` image ou `404` |
| GET `/catalogue/:id/versions/:versionId/audio` | Public pour la version publiée. `download=1` pour une pièce jointe | Flux audio `200` ou plage `206` |

Une publication contient `id,title,artist,description,tags,publishedAt,version,author`.
`author` contient le nom affiché et la bio du compte qui a publié le morceau,
ainsi que son identifiant et, s’il y en a une, l’URL `photoUrl` de sa photo.
Le pseudo devient le nom affiché s’il est renseigné.
Le champ `artist` représente le crédit saisi pour le morceau.
La projection publique ne contient que la version choisie et exclut les notes de travail.
`Page<T>` contient `items,page,limit,total,pages`.

## Maquettes et versions

| Méthode et chemin | Accès et entrée | Succès |
|---|---|---|
| GET `/tracks` | Session, ses propres maquettes. `q`, `tag`, `visibility=private\|public`, `page`, `limit` | `200 Page<Track>` |
| POST `/tracks` | Session. Multipart `audio` obligatoire. `title`, `artist`, `description`, `tags` facultatifs | `201 Track` privé |
| GET `/tracks/:id` | Propriétaire ou ami invité | `200 Track` avec `canManage,versions,shares,message` selon ses droits |
| PATCH `/tracks/:id` | Propriétaire. JSON `title,artist,description,tags` | `204` |
| DELETE `/tracks/:id` | Propriétaire | `204`, supprime la maquette, ses fichiers et retours |
| GET `/tracks/:id/audio` | Propriétaire ou ami invité. Route TP1–3 pour la V1 | Flux audio `200` ou `206` |
| POST `/tracks/:id/versions` | Propriétaire. Multipart `audio`, `note` facultative | `201 Version`. `409` si la limite de 30 versions est atteinte |
| GET `/tracks/:id/versions/:versionId/audio` | Propriétaire ou ami invité. `download=1` facultatif | Flux audio `200` ou `206` |
| PATCH `/tracks/:id/publication` | Propriétaire. JSON `versionId`, ou `null` pour retirer la publication | `204` |
| PATCH `/tracks/:id/seen` | Propriétaire ou ami invité. JSON `versionId` | `204`, mémorise la version vue pour ce partage |

`Track` contient `id,ownerId,title,artist,description,tags,publishedVersionId,
publishedAt,originalName,mimeType,size,createdAt`. Une version contient
`id,number,note,originalName,mimeType,size,createdAt`. La V1 conserve
l’identifiant de la maquette. Le nom de stockage reste côté serveur.
À l’import, le nom du fichier sert de titre si le champ est vide.
Les tags sont saisis sous forme de texte séparé par des virgules, puis renvoyés en
tableau. Les fichiers acceptés sont MP3, WAV, OGG et M4A/MP4 audio, jusqu’à 25 Mio.

## Amis et partages

| Méthode et chemin | Accès et entrée | Succès |
|---|---|---|
| GET `/people` | Session. `q` filtre le nom ou le pseudo | `200 Person[]` |
| GET `/friendships` | Session | `200 {id,status,outgoing,person}[]` |
| POST `/friendships` | Session. JSON `userId` | `201 {id}`. `409` si le couple existe |
| PATCH `/friendships/:id` | Destinataire de l’invitation. JSON `status:"accepted"` | `204` |
| DELETE `/friendships/:id` | Une des deux personnes. Annulation, refus ou retrait | `204` |
| GET `/friends/activity` | Session | `200 Publication[]` |
| POST `/tracks/:id/shares` | Propriétaire. JSON `friendId,message` | `204`. `409` si le partage existe |
| DELETE `/tracks/:id/shares/:friendId` | Propriétaire | `204` |
| GET `/shared` | Session | `200 {id,title,artist,tags,author,message,sharedAt,latestVersion,hasNewVersion}[]` |

`Person` expose seulement `id,name,pseudo,bio`. Un partage privé dépend de
l’amitié acceptée qui l’a créé. Une nouvelle invitation crée une autre relation.

## Retours et notifications

Pour les retours, `R` vaut `/tracks/:id/versions/:versionId/reviews`.
L’accès est limité au propriétaire et aux amis invités, y compris sur une version publiée.

| Méthode et chemin | Entrée et règle | Succès |
|---|---|---|
| GET `R` | Session et accès privé | `200 Review[]` |
| POST `R` | JSON `text,second,parentId`. Un repère en secondes ou `null`. Une réponse renseigne `parentId` | `201 {id}` |
| PATCH `R/:reviewId` | JSON `text` pour l’auteur du message, ou `resolved` pour le propriétaire de la maquette sur le commentaire principal | `204` |
| DELETE `R/:reviewId` | Auteur du message | `204` |
| GET `/notifications/stream` | Session. JWT dans l’en-tête | `200 text/event-stream` avec un signal d’actualisation après un changement |
| GET `/notifications` | Session | `200 {items,unread}`, 50 événements récents et compteur global |
| PATCH `/notifications/:id/read` | Destinataire | `204` |
| PATCH `/notifications/read` | Session | `204`, marque toutes ses notifications comme lues |

Un retour contient `id,parentId,text,second,author,resolved,deleted,createdAt,edited`.
Une notification contient `id,kind,trackId,readAt,createdAt` et le nom de l’expéditeur `actorName`
pour les nouvelles demandes d’ami et leurs acceptations. Les événements
couvrent les invitations, acceptations, partages, versions, retours et réponses.

Le tri et les filtres des retours s’appliquent dans Angular sur la liste de
la version courante. Le bouton de traitement groupé appelle la route
`PATCH` de chaque retour concerné.
