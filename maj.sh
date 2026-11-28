#!/bin/bash
set -e
npm version patch --no-git-tag-version
npm run dist
cp release/*.deb /srv/apt-arbre/
cd /srv/apt-arbre && dpkg-scanpackages . /dev/null | gzip -9c > Packages.gz
sudo apt update && sudo apt install --only-upgrade arbre-genealogique
