# Le lexique de Blue

Un mot par geste : la personne ne doit jamais se demander ce qu'un bouton va faire. Écrit le 08/12/2026 (suggestion G3, validée par le propriétaire devant la maquette : « je valide vas y »). `verif/textes.cjs` tient les règles qui se vérifient toutes seules ; le reste se relit ici avant d'écrire une phrase ou un bouton.

## Les gestes

| Mot | Quand | Ce qu'il fait | Jamais pour |
|---|---|---|---|
| **Annuler** | avant, sur une carte | ne pas faire ; rien ne change | revenir sur ce qui est fait |
| **Défaire** | après, tant que c'est possible (30 s) | revenir à l'état d'avant | refuser une carte |
| **Arrêter** | pendant une réponse ou une tâche | y mettre fin ; ce qui est fait reste fait | fermer l'île |
| **Pause**, **Reprendre** | pendant une tâche | la suspendre, puis la continuer | l'arrêter |
| **Intervenir** | pendant une tâche | reprendre soi-même la fenêtre où Blue travaille ; la tâche se met en pause, « Continuer » la relance | arrêter la tâche |
| **Fermer** | l'île, une vue, le panneau | la replier ; rien n'est perdu | arrêter ce qui tourne |
| Le verbe de l'action | le bouton principal d'une carte | faire ce que la carte dit (« Enregistrer », « Remplir », « Ouvrir ») | « OK », « Oui », « Confirmer » quand un verbe dit mieux |

## Les choses

| Mot | Ce que c'est |
|---|---|
| **Carte** | ce que Blue montre avant d'écrire, d'envoyer ou de supprimer : des lignes à cocher, puis le bouton de l'action |
| **Accord** | ce que la personne donne une fois (l'IA) ou à chaque fois (une étape sensible d'une tâche) |
| **Tâche** | ce que Blue fait à l'écran ou dans le navigateur, étape par étape |
| **Île**, **bande** | Blue ouvert ; la ligne repliée en haut de l'écran |
| **Rappel**, **alerte** | ce que la personne a demandé pour une heure ; ce que l'île montre quelques secondes |

## Les règles d'écriture

- Blue dit « vous », d'une seule langue, sans tiret long.
- Un ou deux mots par bouton ; le détail va dans l'info-bulle.
- Une carte tient en une phrase courte ; ce qui est long se replie (`detail`), sauf ce qui quitte le poste, toujours visible.
- Un échec se dit simplement, avec ce que la personne peut faire.

## Ce qui reste à aligner

- Fait le 09/12/2026 (G3b) : après coup, le bouton dit « Défaire · N s » et ses phrases « Défait : … » ; la carte dit « Se défait pendant 30 s ». « annule » tapé est toujours entendu, comme « défais ». Le contrôle des textes refuse « Annuler · » et « Annulable » dans une phrase du produit.
- Fait le 09/12/2026 : les trois boutons de plus de deux mots ont leur mot court, « Compte rendu », « Intervenir », et dans la démo « Ranger » (des choix de Claude, à corriger devant le résultat) ; `verif/textes-connus.json` est vide, et un bouton de plus de deux mots fait échouer `npm run textes`.
