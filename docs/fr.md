# Smart Meter B Route

Lit un compteur électrique japonais **Route B** depuis Gladys : puissance instantanée (W), énergie cumulée (kWh) et courants des phases R/T (A). Tout reste sur votre réseau local : le compteur est joint en Wi-SUN par une clé USB.

## Installation

1. Demandez le service **Route B** à votre fournisseur d'électricité : il envoie un **identifiant** de 32 caractères et un **mot de passe** de 12 caractères.
2. Branchez une clé USB Wi-SUN (type ROHM BP35A1 / RL7023) sur la machine qui exécute Gladys, à portée du compteur.
3. Exposez la clé au conteneur de l'intégration (par exemple `/dev/ttyUSB0`) et vérifiez que l'utilisateur `node` peut la lire et y écrire.
4. Installez l'intégration depuis le store Gladys.

## Configuration

- **Port série** : chemin de la clé dans le conteneur (par défaut `/dev/ttyUSB0`).
- **Identifiant Route B** et **mot de passe** : stockés comme secrets.
- **Intervalle de rafraîchissement** : de 60 à 3600 secondes.
- **Seuil de puissance** : puissance en W au-dessus de laquelle le déclencheur de scène part (0 le désactive).

Utilisez **Tester la connexion** : rejoindre le réseau du compteur peut prendre environ une minute.

## Utilisation

Le compteur apparaît dans l'écran de découverte dès qu'il a répondu (identifiant basé sur son numéro de série, donc stable). Ajoutez-le pour obtenir l'historique de puissance, d'énergie et de courant.

### Scènes et tableaux de bord

- Déclencheur **Seuil de puissance dépassé** : part quand la puissance franchit le seuil vers le haut (variables : puissance, seuil).
- Déclencheur **Compteur hors ligne** : part une fois quand le compteur ne répond plus après 3 lectures (variable : lectures échouées).
- Action de scène **Lire le compteur maintenant** : renvoie la puissance et l'énergie.
- Widget **Compteur connecté** : puissance et énergie en direct, état de la connexion, dernière lecture et bouton « Lire maintenant ».

## Aide

Rien n'est trouvé : vérifiez l'identifiant, le mot de passe et la portée de la clé. Le périphérique USB doit être lisible par le conteneur. Signalez les problèmes sur le dépôt GitHub de l'intégration.
