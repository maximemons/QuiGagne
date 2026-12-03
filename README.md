# QuiGagne

Le carnet de score de toutes vos soirées jeux. On choisit une feuille, on pose les pions, on note les points manche après manche : QuiGagne fait les additions, tient le classement en direct et garde l’historique des parties. Pensé pour le téléphone posé sur la table, installable comme une appli (PWA). Fichiers statiques et service worker, sans serveur, sans compte, sans compilation : tout reste dans le navigateur et fonctionne hors ligne.

## Les feuilles de score

Une **feuille** fixe les règles du décompte. Deux façons de compter :

- **Par manches** : une ligne par manche, une colonne par joueur, on additionne. La partie s’arrête :
  * **quand on veut** (bouton *Terminer*) ;
  * **à un score** : dès qu’un joueur l’atteint ou le dépasse, à la fin de la manche ;
  * **après N manches** (1 à 99).
- **Par lignes** : une case par catégorie et par joueur, comme une feuille de Yams ou un carnet de fin de partie. Avec un **bonus** facultatif : *si les N premières lignes font au moins tel seuil, tant de points en plus*.

Dans les deux cas, on choisit **qui gagne** : le plus grand score ou le plus petit (points de pénalité).

Feuilles prêtes à l’emploi, rangées par famille (dans le menu de préparation comme dans l’onglet **Feuilles**, où un champ de recherche filtre par nom de jeu ou par famille) :

| Feuille                         | Décompte  | Gagne      | Fin de partie |
| ------------------------------- | --------- | ---------- | ------------- |
| **Pour tous les jeux**          |           |            |               |
| Partie libre                    | Manches   | Plus grand | Quand on veut |
| Partie libre, score bas         | Manches   | Plus petit | Quand on veut |
| Manches gagnées                 | Manches   | Plus grand | Quand on veut (1 au gagnant de la manche) |
| Premier à 3 victoires           | Manches   | Plus grand | À 3 |
| **Jeux de cartes**              |           |            |               |
| Skyjo                           | Manches   | Plus petit | À 100 |
| Skyjo Action                    | Manches   | Plus petit | À 100 |
| 6 qui prend !                   | Manches   | Plus petit | À 66 |
| Uno                             | Manches   | Plus grand | À 500 |
| Flip 7                          | Manches   | Plus grand | À 200 |
| Belote (une colonne par équipe) | Manches   | Plus grand | À 1 000 |
| Coinche (une colonne par équipe)| Manches   | Plus grand | À 2 000 |
| Tarot                           | Manches   | Plus grand | Quand on veut |
| Rami                            | Manches   | Plus petit | Quand on veut |
| Mah-Jong                        | Manches   | Plus grand | Quand on veut |
| Love Letter                     | Manches   | Plus grand | À 4 pions Faveur |
| Saboteur                        | Manches   | Plus grand | Après 3 manches |
| Munchkin                        | Manches   | Plus grand | Niveau 10 |
| Boss Monster                    | Manches   | Plus grand | À 10 âmes |
| The Game (coopératif)           | Manches   | Plus petit | Quand on veut |
| Citadelles                      | 5 lignes  | Plus grand | Feuille remplie |
| Courtisans                      | 3 lignes  | Plus grand | Feuille remplie |
| 7 Wonders Architects            | 4 lignes  | Plus grand | Feuille remplie |
| **Jeux de dés**                 |           |            |               |
| Yams                            | 13 lignes | Plus grand | Feuille remplie ; bonus de 35 si les six premières lignes font 63 |
| 10 000                          | Manches   | Plus grand | À 10 000 |
| Catan, le jeu de dés            | Manches   | Plus grand | Après 15 tours |
| **Plateaux et tuiles**          |           |            |               |
| Scrabble                        | Manches   | Plus grand | Quand on veut |
| Carcassonne                     | 5 lignes  | Plus grand | Feuille remplie |
| Akropolis                       | 6 lignes  | Plus grand | Feuille remplie |
| Harmonies                       | 6 lignes  | Plus grand | Feuille remplie |
| Rising Sun                      | 4 lignes  | Plus grand | Feuille remplie |
| 7 Wonders                       | 7 lignes  | Plus grand | Feuille remplie |
| Wingspan                        | 6 lignes  | Plus grand | Feuille remplie |
| Trivial Pursuit                 | Manches   | Plus grand | À 6 camemberts |
| **Ambiance et duels**           |           |            |               |
| Dixit                           | Manches   | Plus grand | À 30 |
| Blanc Manger Coco               | Manches   | Plus grand | Quand on veut |
| Backgammon (match)              | Manches   | Plus grand | Match en 7 |
| Abalone                         | Manches   | Plus grand | À 6 billes |
| Awalé                           | Manches   | Plus grand | À 25 graines |

Les feuilles prêtes à l’emploi ne se modifient pas : on les **duplique** pour en faire une variante (règles maison, autre score de fin). Les feuilles personnalisées se créent, se modifient et se suppriment dans l’onglet **Feuilles**. Supprimer une feuille ne touche pas aux parties déjà jouées : chaque partie garde une copie de sa feuille.

## Une partie

- **Joueurs** : de 1 à 12, chacun avec un **pion** de couleur (rouge, bleu, vert, jaune, violet, orange, turquoise, rose). Toucher le pion change sa couleur, la flèche change l’ordre. Les joueurs déjà venus jouer s’ajoutent d’un geste.
- **Saisie** : une case par joueur. *Entrée* passe à la case suivante, et valide la manche sur la dernière. Une case vide compte pour 0. Le bouton **±** change le signe de la case sélectionnée, pour les claviers de téléphone qui n’ont pas de signe moins. Les manches passées se corrigent directement dans le tableau.
- **La piste** : au-dessus du tableau, chaque pion avance sur sa ligne. Avec un score de fin, la piste mène à la ligne d’arrivée ; sinon, elle va du plus petit au plus grand total. Le joueur en tête porte la couronne.
- **Classement** : rangs « olympiques », deux joueurs à égalité partagent le même rang (1er, 1er, 3e).
- **Annuler la manche** remet la dernière manche dans la saisie. **Abandonner** efface la partie sans la garder.
- La partie en cours est enregistrée à chaque case : on peut fermer l’appli, elle reprend où on l’a laissée.
- **Écran allumé** : pendant une partie, l’écran ne se met pas en veille (Screen Wake Lock, si le navigateur le permet).

À la fin, un **podium** et le classement complet. On peut **rejouer avec les mêmes joueurs**, lancer une nouvelle partie ou **corriger la dernière manche** si elle a déclenché la fin par erreur.

## Historique

Chaque partie terminée rejoint l’historique (300 au plus, les plus anciennes partent d’elles-mêmes) avec sa feuille, sa date et le classement complet. Le **palmarès** compte les victoires et les parties de chaque joueur ; un joueur est reconnu à son nom, sans tenir compte des majuscules ni des espaces en trop. Une victoire partagée compte pour chacun des ex aequo.

## Réglages

- **Garder l’écran allumé pendant une partie** : activé par défaut.
- **Son et vibration** : désactivé par défaut.
- **Sauvegarde** : *Exporter* télécharge un fichier JSON avec les feuilles personnalisées et l’historique ; *Importer* le fusionne avec les données de l’appareil, sans rien écraser.
- **Effacer les données de cet appareil** : réglages, feuilles, partie en cours et historique.

## Charte graphique

- **Logo** : un pion couronné sur un plateau violet nuit, une ligne de cases en pointillés à ses pieds. Fichiers : `favicon.svg`, `favicon.ico`, `icons/`.

- **Couleurs** : le **plateau** (piste et podium) est toujours sombre, comme un plateau posé sur la table ; le reste est un carnet clair et lisible. La couleur de chaque pion suit son joueur partout : liseré de colonne, piste, podium, historique. L’or est réservé au premier.

  | Rôle                          | Clair     | Sombre    |
  | ----------------------------- | --------- | --------- |
  | Plateau                       | `#2A2245` | `#241C40` |
  | Cerise (saisie, navigation)   | `#C2245A` | `#FF6F9C` |
  | Or (premier, bonus)           | `#8F6200` / `#F2C14E` | `#F2C14E` |
  | Encre, boutons principaux     | `#1E1B34` | `#ECEAF6` |
  | Fond                          | `#EEEDF4` | `#12111C` |
  | Surface                       | `#FFFFFF` | `#1C1A2A` |
  | Suppression                   | `#B3261E` | `#FF7B70` |

  | Pion      | Couleur   |
  | --------- | --------- |
  | Rouge     | `#E5484D` |
  | Bleu      | `#4F6EF0` |
  | Vert      | `#2E9E64` |
  | Jaune     | `#E9AE12` |
  | Violet    | `#9A5BDC` |
  | Orange    | `#F2721E` |
  | Turquoise | `#149E91` |
  | Rose      | `#E0489E` |

- **Typographie** : *Big Shoulders Display*, étroite et haute comme un tableau d’affichage de stade, pour les titres et les totaux ; *Atkinson Hyperlegible* pour le texte et la saisie, lisible de l’autre bout de la table, à tout âge (Google Fonts).

- **Formes** : boutons en pilule, plateau aux coins plus ronds que les panneaux, tableau aux colonnes figées (en-tête, joueurs, totaux).

- **Mouvement** : seuls les pions bougent. Ils avancent sur la piste quand une manche est validée, le nouveau premier fait un petit saut, et les marches du podium montent à la fin. Tout est coupé si le système demande moins d’animations.

---

## Lancer et héberger

Aucune installation : ce sont des fichiers statiques.

- En local : `npx serve .` puis `http://localhost:3000` (ou `python3 -m http.server`).
- En ligne : n’importe quel hébergement statique (GitHub Pages, Netlify, un serveur web…). Le service worker, l’installation et l’écran allumé demandent du HTTPS (ou `localhost`).

Après une mise à jour des fichiers, changer `VERSION` dans `sw.js` pour que les appareils récupèrent la nouvelle version.

## Données personnelles

Les noms des joueurs sont des données personnelles. QuiGagne les traite le moins possible :

- **Rien ne quitte le navigateur** : pas de serveur, pas de compte, pas de mesure d’audience. Seules les polices sont chargées depuis Google Fonts (aucun nom ni score n’y transite).
- Tout est rangé dans le `localStorage` de l’appareil, et s’efface d’un bouton (une partie, l’historique, ou tout).
- Un prénom ou un surnom suffit : inutile de saisir un nom complet.
- Le fichier d’**export** contient les noms et les scores : il sort de l’appareil uniquement si on le partage soi-même. À ranger comme n’importe quel document personnel, et à ne pas déposer dans un dépôt public.
- Le service worker ne met en cache que les fichiers de l’appli.
- Les noms sont toujours affichés comme du texte, jamais interprétés comme du HTML.

## Structure

```
index.html
css/style.css
js/app.js                navigation, préparation, partie, piste, résultat, feuilles, historique, réglages
js/score-core.js         calculs : saisie, totaux, bonus, classement, fin de partie, palmarès
js/presets.js            feuilles prêtes à l’emploi (Skyjo, Tarot, Carcassonne…) et leurs familles
js/effects.js            son, vibration, totaux qui défilent, pions qui sautent
js/store.js              stockage dans le navigateur : réglages, feuilles, partie en cours, historique, sauvegarde
sw.js                    service worker : hors ligne, cache des polices
manifest.webmanifest     installation sur l’écran d’accueil, raccourcis
icons/                   icônes de l’appli et badge
```

Données du navigateur (`localStorage`) :

```
qg:prefs     { sound, keepAwake, lastSheetId }
qg:sheets    [{ id, name, mode: "rounds" | "categories", winner: "high" | "low",
                end: { type: "free" | "target" | "rounds", value },
                categories: [{ id, label }], bonus: { count, threshold, points } | null }]
qg:current   { id, sheet, players: [{ id, name, color }], rounds: [[score…]],
               cells: { idLigne: [score | null…] }, draft: [texte…], startedAt, status: "playing" }
qg:history   [{ …même forme, status: "done", endedAt }]  (300 au plus, la plus récente d’abord)
```

Fichier de sauvegarde :

```
{ format: "quigagne-sauvegarde", version: 1, exportedAt, sheets: [...], history: [...] }
```
