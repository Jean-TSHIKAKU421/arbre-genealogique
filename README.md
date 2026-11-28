# Arbre généalogique (Electron + React)

## Tester sur Kali Linux
sudo apt update && sudo apt install -y nodejs npm
npm install
npm run dev        # mode développement (rechargement à chaud)
npm start          # build + lancement en mode "production"

## Créer le .deb
npm run dist
sudo apt install ./release/arbre-genealogique_1.0.0_amd64.deb
arbre-genealogique   # (ajoutez --no-sandbox si vous êtes connecté en root)
