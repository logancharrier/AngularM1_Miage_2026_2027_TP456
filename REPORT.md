# Rapport des TP4–6

Le projet part de la bibliothèque audio des TP1–3. L’idée est de pouvoir
faire écouter un morceau en cours à un ami, récupérer ses retours et publier
la version choisie quand elle est prête.

## Démo du projet

Sur une base neuve, il faut créer deux comptes. Une fenêtre normale et une
fenêtre privée suffisent pour garder les deux sessions ouvertes. Le [README](README.md)
explique le lancement et indique où trouver les MP3 de test.

1. Le premier compte importe une maquette. Elle est privée au départ. Il envoie
   une demande d’ami au second compte, qui la voit arriver dans la cloche.
   Une fois l’invitation acceptée, il peut lui partager le morceau.
2. Le second compte ouvre **Partagés avec moi**, écoute et laisse un retour
   sur un passage. Le commentaire apparaît comme un repère sur la forme d’onde.
3. Le premier compte clique sur le repère pour réécouter le passage. Il peut
   répondre, marquer le retour comme traité ou filtrer la liste pour retrouver
   ce qu’il reste à faire. Les retours peuvent être triés par date ou par
   position dans le morceau.
4. Il importe une V2 et la publie. Les retours sur la V1 restent sur la V1.
   Après retrait du partage, la V2 reste écoutable dans **Découvrir**, où les
   publications récentes sont consultables et filtrables par titre, artiste
   ou tag.

## Mise en œuvre

La base Angular, Express et MongoDB a été conservée. MongoDB enregistre les
métadonnées et les fichiers audio restent sur le disque du serveur.
Pour une piste privée, l’API vérifie le JWT et les droits avant de renvoyer
le fichier. Le frontend l’utilise pour le lecteur et calcule la forme d’onde
dans le navigateur. La lecture d’un fichier privé est refusée dès la
prochaine requête après retrait du partage.

Chaque notification est enregistrée en base. Le flux SSE donne le signal
au navigateur pour actualiser la cloche et son compteur. Le détail du
découpage est dans [TACHES.md](TACHES.md).

## Vérifications

- Le build Angular réussit et les 19 tests frontend passent.
- Les 12 tests Express passent avec MongoDB en local. Le scénario
  d’intégration vérifie notamment qu’un ami peut lire un fichier partagé,
  que l’accès privé est refusé après révocation et que la version publiée
  reste accessible.
- Dans le navigateur, le parcours a été vérifié avec deux comptes et un
  visiteur. Le déplacement dans la forme d’onde au clavier a aussi été
  vérifié sur un morceau public dans la version finale.

## Usage de l’IA

Codex a aidé à préciser les fonctionnalités, à reprendre le code des TP1–3
et à écrire une partie du code, des tests et de la documentation.

La compétence [frontend-design d’Anthropic](https://github.com/anthropics/skills/tree/main/skills/frontend-design)
a servi pendant la refonte visuelle. Elle a guidé le choix de la palette et
des polices, l’organisation du catalogue et du lecteur, puis la vérification
de la mise en page sur mobile.
