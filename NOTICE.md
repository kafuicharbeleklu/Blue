# Ce que Blue doit à d'autres

## Coucou (Mochi)

La mécanique de Blue reprend celle de Mochi, le compagnon de l'application **Coucou** de Louis Raillé, dont le code est publié sous **licence MIT** : l'île qui pend du bord haut (ses dimensions, ses ressorts, ses courbes, sa machine à états et ses durées), le moteur du personnage (le regard, les clignements, les émotions, la tape, le vertige, le saut, le classeur avalé) et la discussion dans l'île. Elle a été portée en JavaScript avec ses propres réglages, puis modifiée.

**Ne sont pas repris** : le nom Coucou, le personnage Mochi, son icône et ses sons, qui restent « © Louis Raillé, tous droits réservés ».

La licence MIT demande que sa mention de droits et son texte accompagnent les copies de portions substantielles du code. Le texte ci-dessous est celui de la licence MIT ; **la ligne de droits exacte est à reprendre du dépôt de Coucou** avant toute diffusion publique de ce projet.

```
MIT License

Copyright (c) Louis Raillé

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Le génie de macOS

Quand on ouvre Blue par son icône, l'île en sort comme une fenêtre de macOS revient du Dock. Le déroulé de l'effet et ses chiffres (0,7 s ; les courbes de l'entonnoir de 0 à 50 % ; la glissée de 40 à 100 % ; des courbes en accélération puis décélération quadratiques ; la sortie du Dock jouée comme la réduction à l'envers) viennent de deux recréations de cet effet publiées sous **licence MIT** :

- **Genie**, de Harshil Shah (https://github.com/HarshilShah/Genie), qui refait l'effet de macOS : Copyright (c) 2021 Harshil Shah ;
- **BCGenieEffect**, de Bartosz Ciechanowski (https://github.com/Ciechan/BCGenieEffect), de même structure (des tranches, deux temps qui se chevauchent) : Copyright (c) 2012 Bartosz Ciechanowski.

Le code de Blue est le sien (des bandes d'une copie de l'île, en CSS) ; aucun fichier de ces projets n'est repris. Le texte de la licence MIT est celui reproduit plus haut.

## Le personnage

Blue (`outils-image/Blue.png`) est une image générée par le propriétaire de ce projet, qui en a fixé chaque trait : il est animé tel quel, jamais redessiné.

## Les polices

La feuille de styles nomme Inter et IBM Plex Mono si l'application hôte les fournit, puis les polices du système. Aucune police n'est livrée ici.

## Geist (sa police)

Blue s'écrit en **Geist**, la police de Vercel, livrée avec lui : `assets/polices/geist-latin-wght-normal.woff2`, `geist-latin-ext-wght-normal.woff2`, `geist-latin-wght-italic.woff2` et `geist-latin-ext-wght-italic.woff2`, repris sans modification du paquet `@fontsource-variable/geist` (5.3.0).

Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font).

Elle est publiée sous la **SIL Open Font License, version 1.1**, qui permet de l'utiliser, de la joindre à un logiciel et de la redistribuer, à condition que sa mention de droits et sa licence l'accompagnent : le texte entier est dans `assets/polices/OFL.txt`.
