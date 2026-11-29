# Utiliser MongoDB Atlas

MongoDB Atlas est une option pour lancer l’API des TP4–6. Avec MongoDB en
local, suivre directement le [README](README.md).

## Préparer la connexion

1. Ouvrir un cluster Atlas et ajouter l’adresse IP du poste à la liste
   d’accès du projet.
2. Créer un utilisateur de base de données qui a les droits de lecture et
   d’écriture sur `tp4`.
3. Dans **Connect**, choisir **Drivers**, puis **Node.js**. Copier l’URI,
   renseigner le mot de passe de l’utilisateur de base et utiliser `tp4`
   comme nom de base dans le chemin de l’URI.

La [documentation MongoDB Atlas](https://www.mongodb.com/docs/atlas/driver-connection/)
décrit les étapes dans le tableau de bord.

## Configurer le backend

Depuis le dossier `backend`, copier `.env.example` vers `.env` lors
de la première installation. Renseigner `MONGODB_URI` et un `JWT_SECRET`
aléatoire d’au moins 32 caractères dans `.env`. Le fichier reste local.

```bash
npm ci
npm start
```

L’API attend la connexion MongoDB avant de démarrer. On peut ensuite
vérifier [la route de santé](http://localhost:3000/api/health) et créer un
compte depuis l’interface Angular.

Si la connexion échoue, vérifier l’adresse IP autorisée, le mot de passe
de l’utilisateur MongoDB et le nom de la base dans l’URI.
