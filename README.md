# 🃏 Cartes Ninja

Duel 2D en ligne de stickmen ninjas qui se lancent des cartes à jouer.
Deux joueurs, deux PC, connexion directe pair-à-pair (PeerJS / WebRTC) : aucun serveur à payer.

## Jouer
1. Ouvre le lien du jeu (GitHub Pages).
2. Choisis ta couleur avec ← → (Cœur, Trèfle, Pique ou Carreau).
3. **Créer une partie** → un code de 5 caractères s'affiche (touche C pour copier le lien direct).
4. Ton pote ouvre le même lien, choisit **Rejoindre une partie** et tape le code (ou ouvre directement le lien d'invitation).
5. Le combat démarre tout seul. Pas d'adversaire sous la main ? **Entraînement contre un bot**.

## Touches (100 % clavier, AZERTY ou QWERTY)
Le clavier est détecté automatiquement et peut être changé dans le menu (« Clavier »).
Les lettres sont lues par position : A/Z en AZERTY = Q/W en QWERTY. Toutes les attaques sont sur une seule rangée : A Z E R T Y U I (AZERTY) ou Q W E R T Y U I (QWERTY).

| Touche | Action |
|---|---|
| ← → / ↑ | Se déplacer / sauter (double saut) |
| ↓ | S'allonger (les cartes passent au-dessus) · ↓ + ↑ : descendre d'une plateforme |
| Espace | Cartes 2 à 6 (recharge 2 s chacune), maintenir = tir rapide |
| 7 ou A (Q en QWERTY) | Lucky card (1× par partie) : Valet, Dame, Roi ou As au hasard, 10 % de Joker |
| 8 ou Z (W en QWERTY) | Boomerang (touche à l'aller et au retour, ×1,2 si les deux) |
| 9 ou E | Parade : maintenir la touche (2 s max), recharge proportionnelle au temps tenu (8 s max) |
| 0 ou R | Dash ninja invincible (recharge 5 s) |
| T / Y / U / I | Valet / Dame / Roi / As de ta couleur |
| Échap | Pause / quitter · M : couper le son |

## Entraînement
Choisis l'adversaire : **Mannequin** (inerte, immortel, se soigne seul), **Facile**, **Moyen** ou **Difficile**, et la couleur du bot (ou aléatoire).

## Mettre en ligne sur GitHub Pages
1. Crée un dépôt public sur github.com (ex. `cartes-ninja`).
2. Envoie-y tous les fichiers de ce dossier (bouton « Add file → Upload files », ou `git push`).
3. Dans le dépôt : **Settings → Pages → Source : Deploy from a branch → Branch : main / (root) → Save**.
4. Une à deux minutes plus tard le jeu est en ligne à `https://<ton-pseudo>.github.io/cartes-ninja/`.

## Fichiers
- `index.html`, `style.css` : page et menus
- `js/sim.js` : règles du jeu (tourne chez celui qui crée la partie)
- `js/render.js` : dessin, animations, effets, sons
- `js/net.js` : connexion PeerJS
- `js/main.js` : menus clavier, bot, boucle de jeu

Si la connexion échoue, c'est en général un réseau très filtré (école, entreprise) : essayez depuis une autre connexion.
