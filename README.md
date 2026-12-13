# Bordée !

Jeu de pirates multijoueur dans le navigateur, sans installation ni compte. Tous les joueurs partagent le même océan et jouent les uns contre les autres. On peut aussi jouer seul.

**[Jouer](https://pirate.hacker-vaillant.com)**

![Cinq navires vus du ciel, le tableau de bord et la carte](docs/mer.jpg)

## Le jeu

On commence avec un cotre, quinze hommes et cinq canons par bord. Au nord-est, La Veuve Noire attend le premier qui osera.

- **Naviguer** : le vent décide de la vitesse et de la portée des tirs. La nuit et la brume réduisent la vue.
- **Combattre** : boulets contre les coques, chaînes contre les voiles, mitraille contre les équipages. Il faut aussi éteindre le feu et boucher les voies d'eau.
- **Aborder** : quand les coques se touchent, chacun choisit son ordre. La salve bat la charge, la charge bat la garde, la garde bat la salve.
- **Commercer** : dix ports avec leurs prix, des têtes mises à prix, des cartes au trésor.
- **Dominer** : attaquer le convoi au trésor, prendre des ports, se venger de qui vous a coulé.
- **Sur téléphone** : le pouce gauche tient la barre, le droit vise et tire. Le jeu fonctionne debout ou couché.
- **Personnaliser** : pavillon, voiles, coque, figure de proue, et des matelots qui ont un nom et peuvent mourir.

![Abordage entre deux équipages](docs/abordage.jpg)

Douze navires, du cotre au vaisseau amiral :

![Les douze navires du jeu](docs/navires.jpg)

## Comment c'est fait

JavaScript, Canvas 2D, WebGL et Web Audio, avec Node.js pour le serveur. Pas de bibliothèque ni d'étape de compilation. Le jeu ne charge aucun son ni aucune image : tout est dessiné et synthétisé par le code.

Une même simulation tourne sur le serveur pour l'océan commun, et dans la page pour jouer seul. Le serveur calcule tout, vingt fois par seconde. La page n'envoie que des ordres (barre, tir, achat) et ne reçoit que ce que le capitaine peut voir.

| Fichier | Contenu |
|---|---|
| `site/data.js` | Équilibrage : navires, îles, rencontres, prix |
| `site/rules.js` | Calculs communs à la simulation et à l'affichage |
| `site/world.js` | Simulation |
| `site/net.js` | Réception des vues, effets, jeu en solo |
| `site/draw.js`, `water.js`, `battle.js` | Rendu de la mer, des navires et des abordages |
| `site/decor.js` | Pavillons, forts, épaves, kraken et animaux |
| `site/sound.js`, `music.js` | Bruitages, ambiance, musique, chansons et voix |
| `site/main.js` | Commandes et interface |
| `server/` | Serveur de l'océan commun et WebSocket |

Quand les messages échangés changent, augmenter `VERSION` dans `site/data.js` : les pages restées ouvertes sont alors invitées à se recharger.

## Jouer seul en local

Ouvrir `site/index.html` dans un navigateur. L'océan commun demande le déploiement ci-dessous.

## Déployer

Sur une Debian 12 :

```bash
ansible-playbook -i localhost, -c local deploy/playbook.yml
```

| Service | Rôle |
|---|---|
| `bordee` | Caddy, port 8081 : fichiers du jeu et relais vers l'océan |
| `bordee-ocean` | Simulation, sur un réseau interne sans accès à Internet |

Les deux conteneurs tournent avec un compte sans privilège, en lecture seule. Le playbook ne modifie ni le pare-feu ni les autres services. Le HTTPS est à assurer par un proxy inverse placé devant le serveur, qui doit laisser passer les WebSockets.

Les capitaines sont enregistrés dans `/srv/bordee/data/capitaines.json`, les ports conquis dans `ocean.json`, à côté. Chaque navigateur garde un jeton, dont le serveur ne conserve que l'empreinte. Un capitaine absent 90 jours est oublié.
