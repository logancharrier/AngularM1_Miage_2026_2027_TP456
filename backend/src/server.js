import mongoose from "mongoose";
import { createApp } from "./app.js";
import { Friendship } from "./models/Friendship.js";

// Le port et l'URI viennent de l'environnement du backend, jamais d'Angular.
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Configurez un JWT_SECRET d’au moins 32 caractères dans backend/.env.");
}
const uri = process.env.MONGODB_URI;

if (!uri) {
  const error = new Error("MONGODB_URI manque dans backend/.env");
  console.error("[startup] Configuration MongoDB absente", error);
  throw error;
}

try {
  // `await` suspend le démarrage jusqu'à la connexion effective à MongoDB.
  // Le `then` rend le succès visible dans les logs.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 }).then(() => {
    console.log("[startup] Connecté à MongoDB");
    console.log(
      "[startup] La base est prête à recevoir des données",
    );
    console.log(`[startup] Vérification : http://localhost:${port}/api/health`);
  });
} catch (error) {
  // Ne pas démarrer une API qui ne peut pas accéder à sa base de données.
  console.error("[startup] Échec de connexion à MongoDB", error);
  throw error;
}

await Friendship.init();

const server = createApp().listen(port, host, () => {
  console.log(`TP4 API: http://localhost:${port}/api/health`);
});

// Le callback `error` couvre notamment un port déjà utilisé.
server.on("error", async (error) => {
  console.error(`[startup] Impossible d'écouter sur le port ${port}`, error);
  process.exitCode = 1;
  await mongoose.disconnect();
});
