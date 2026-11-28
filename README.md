<div align="center">

<img src="build/icon.png" alt="Logo" width="110" />

# Arbre généalogique

**Votre famille, branche par branche.**
Une application de bureau pour construire, explorer et conserver l'arbre généalogique de n'importe qui — 100 % local.

[![Version](https://img.shields.io/github/v/release/Jean-TSHIKAKU421/arbre-genealogique?color=2c5d63&label=version)](https://github.com/Jean-TSHIKAKU421/arbre-genealogique/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/Jean-TSHIKAKU421/arbre-genealogique/release.yml?label=release)](https://github.com/Jean-TSHIKAKU421/arbre-genealogique/actions)
![Plateformes](https://img.shields.io/badge/Linux%20%7C%20Windows-6fb3ba)
![Electron](https://img.shields.io/badge/Electron-33-47848f?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=black)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-e0aa45)](#licence)

[**Télécharger**](https://github.com/Jean-TSHIKAKU421/arbre-genealogique/releases/latest) · [**Site web**](https://Jean-TSHIKAKU421.github.io/arbre-genealogique/) · [**Signaler un bug**](https://github.com/Jean-TSHIKAKU421/arbre-genealogique/issues)

</div>

---

## ✨ Fonctionnalités

| | |
|---|---|
| 🌳 **Monter ou descendre** | Partez d'une personne, remontez jusqu'à 5 générations d'ascendants ou descendez jusqu'à 5 générations de descendants. |
| 🛡️ **Règles de cohérence** | Pas d'enfant sans père et mère, pas de boucle (on ne peut pas être son propre ancêtre), dates vérifiées, unions entre parents ou entre frères et sœurs refusées. |
| 💞 **Plusieurs unions** | Une personne peut avoir plusieurs unions (marié·e, en couple, divorcé·e), avec les demi-frères et demi-sœurs. |
| 📷 **Mode photo** | Photo ronde pour chaque personne, recadrée automatiquement ; une icône selon le sexe à défaut. |
| 🏷️ **Tribus** | Transmises par le père, puis par la mère à défaut, avec la lignée des grands-pères. |
| 🌗 **Confort** | Thème clair ou sombre, zoom (Ctrl + molette), recherche par nom ou tribu, export et import JSON. |
| 🔄 **Mises à jour** | Détection de nouvelle version au démarrage, au retour de la connexion, puis toutes les 4 h. |

## 📦 Installation

Téléchargez le fichier de votre système depuis la [dernière version](https://github.com/Jean-TSHIKAKU421/arbre-genealogique/releases/latest).

<details open>
<summary><b>Windows 10 / 11 (64 bits)</b> — installateur <code>.exe</code></summary>

Lancez `arbre-genealogique-setup-<version>.exe`. L'application n'étant pas signée, Windows peut afficher un avertissement : cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.
</details>

<details>
<summary><b>Linux</b> — AppImage (recommandé, mise à jour automatique)</summary>

```bash
chmod +x arbre-genealogique-*.AppImage
./arbre-genealogique-*.AppImage
```

Si l'AppImage ne se lance pas : `sudo apt install libfuse2`.
</details>

<details>
<summary><b>Debian, Ubuntu, Kali…</b> — paquet <code>.deb</code></summary>

```bash
sudo apt install ./arbre-genealogique_*_amd64.deb
arbre-genealogique          # ajoutez --no-sandbox si vous êtes connecté en root
```

Un `.deb` ne peut pas se mettre à jour seul : l'application affiche un bandeau quand une version plus récente existe, puis il suffit de réinstaller le nouveau fichier.
</details>

## 💾 Vos données

Tout reste sur votre ordinateur, rien n'est envoyé en ligne.

| Donnée | Emplacement |
|---|---|
| Arbre (`genealogie.json`) | Dossier de données de l'application (`~/.config/Arbre Genealogique/` sous Linux, `%APPDATA%\Arbre Genealogique\` sous Windows), sauvegarde automatique |
| Photos | Même dossier (`photos/`) + copie de secours dans `Documents/ArbreGenealogique/photos/` |
| Export | Bouton **Exporter** : fichier JSON de votre choix (les photos ne sont pas incluses) |

## 🛠️ Développement

Prérequis : [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
npm install
npm run dev          # Vite + Electron avec rechargement à chaud
npm start            # build de production puis lancement
```

| Commande | Résultat |
|---|---|
| `npm run dist` | Paquet `.deb` dans `release/` |
| `npm run dist:linux` | `.deb` + AppImage |
| `npm run dist:win` | Installateur Windows (NSIS) |

### Structure

```
electron/   main.cjs (fenêtre, fichiers, photos, mises à jour) · preload.cjs (pont sécurisé)
src/        logic.js (modèle et règles) · App.jsx · Tree.jsx · Forms.jsx · Splash.jsx · Avatar.jsx
docs/       site de présentation (GitHub Pages)
.github/    workflow de publication
```

Le modèle est volontairement simple : `persons` (les personnes) et `unions` (un père + une mère et leurs enfants). Chaque modification passe par une transaction qui est rejetée si une règle d'intégrité est violée.

## 🚀 Publier une version

```bash
npm version patch          # 1.0.3 → 1.0.4 (commit + tag v1.0.4)
git push --follow-tags
```

Le tag déclenche le workflow **Release** : construction du `.deb` et de l'AppImage (Ubuntu) et de l'installateur `.exe` (Windows), puis création de la release GitHub avec les fichiers de mise à jour automatique.

## Licence

MIT © Jean TSHIKAKU
