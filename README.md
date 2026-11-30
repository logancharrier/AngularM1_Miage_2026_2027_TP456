# AngularM1_Miage_2026_2027_TP456

**Une application pour partager des maquettes audio et recueillir des retours.**
Le projet reprend la bibliothèque des TP1–3 et y ajoute le partage entre comptes.

## Lien vers la vidéo de démonstration 

Ayant un doute sur le format de la vidéo de démonstration que vous souhaitez, j'avais d'abord réalisé une première version avec mes explications mais la vidéo durait 8 minutes, c'est pourquoi j'ai préféré vous proposer une version courte avec montage sans commentaires qui montre concrètement les différentes fonctionnalités du projet.

Vous trouverez quand même la version longue si jamais vous souhaitez la visionner mais je recommande la première.

Version courte : https://youtu.be/ksJIyA-6vzY 

Version longue avec commentaires : https://youtu.be/5HV90Gva4zE?is=EtzEG9gTBpnQe5FB

## Ajouts par rapport aux TP1–3

Les comptes, l’import et la lecture audio existaient déjà.

- **Bibliothèque et versions** — modifier le titre, l’artiste, la description ou les tags, filtrer les maquettes par visibilité, ajouter une nouvelle version avec une note et choisir laquelle publier.
- **Amis** — rechercher un compte par nom ou pseudo, envoyer une invitation, l’accepter, la refuser ou l’annuler. On peut aussi retirer un ami et consulter les publications récentes de ses amis.
- **Partage privé** — donner accès à une maquette à un ami, joindre un message et retirer l’accès. Le destinataire retrouve le morceau dans **Partagés avec moi** et voit si une nouvelle version est disponible.
- **Forme d’onde** — visualiser le morceau et déplacer la lecture à la souris ou au clavier. Les commentaires horodatés apparaissent comme des repères cliquables.
- **Retours** — commenter une version, répondre, modifier ou supprimer ses messages. Les retours se trient par date ou par repère et se filtrent selon leur état. Le propriétaire peut les marquer comme traités un par un ou en groupe.
- **Notifications en direct** — cloche avec compteur, date et heure pour les demandes d’ami et leur acceptation, les partages, les nouvelles versions et les retours. L’historique permet de marquer les notifications comme lues une par une ou toutes ensemble.
- **Catalogue et profils** — consulter les ajouts récents, chercher par titre, artiste ou tag, écouter ou télécharger la version publique. Le nom du compte ouvre son profil avec sa bio, sa photo et ses titres publics. Pseudo, bio et photo se modifient dans **Compte → Profil**.
- **Refonte de l’interface** — nouvelle typographie, palette et mise en page sur le catalogue, le lecteur, la bibliothèque et les écrans de compte. La navigation s’adapte aussi au mobile. La compétence `frontend-design` a guidé la refonte.

## Lancer le projet

Le projet utilise Node.js 24.15+ (branche 24 LTS) et MongoDB.

**Backend**, depuis la racine du dépôt.

```bash
cd backend
npm i
cp -n .env.example .env
```

Dans `backend/.env`, renseigner `JWT_SECRET` (32 caractères minimum) et
utiliser l’URI d’exemple si MongoDB tourne en local sur le port 27017.
Pour une base distante, voir le [guide MongoDB Atlas](ATLAS_SETUP.md).
Démarrer ensuite le backend.

```bash
npm start
```

**Frontend**, dans un deuxième terminal ouvert à la racine du dépôt.

```bash
cd frontend-starter
npm i
npm start
```

Ouvrir [localhost:4200](http://localhost:4200).

## Démo

Créer deux comptes dans deux sessions de navigateur. Les [MP3 de test](frontend-starter/fichiers-audio-de-test/)
sont dans le dépôt. Le [rapport](REPORT.md) donne le déroulé de la démo,
les résultats des tests et l’usage de l’IA pendant le projet.
