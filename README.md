# Karam

Jaetha: a daily resolution tracker for two people, with 3D characters, reminders and a shared path.

Run on this computer: `npm install`, then `npm start`, then open http://localhost:5317

## Put it on a cloud server
Needs a Linux server with Docker and ports 80 and 443 open.

1. Copy this folder to the server, without `node_modules` and `data`.
2. `cp .env.example .env` and fill in both values.
3. `docker compose up -d --build`
4. Open `https://<your DOMAIN>` on your phone, create your account with the setup code, and install the app.
5. Your partner opens the same address and signs up with the invite code shown in your app.

The database is one SQLite file in the `data` volume.

- Back up: `docker compose exec app node -e "new (require('node:sqlite').DatabaseSync)('/data/side-by-side.db').exec(\"vacuum into '/data/backup.db'\")"` then `docker compose cp app:/data/backup.db .` (delete the old backup first)
- Forgotten password: `docker compose exec app node server.js reset-password <username>`

The 3D people live in `src/people.js`, the hilltop and sky in `src/land.js`, and their movements in `src/character.js`. After changing them, run `npm run build`. Bodies, skins and clothes are based on MakeHuman's public domain (CC0) assets; see `tools/people`.

## On an Instabox machine

1. `cp .env.example .env` and set `SETUP_CODE`.
2. `docker compose -f compose.instabox.yaml up -d --build`
3. `instabox-port publish 5317 --name karam`, then put that host name in `.env` as `DOMAIN` and repeat step 2.

Reminders are only sent while the machine is awake.

To use faces of your own, put `him.bin`, `her.bin` and the `skin-` and `body-` textures in `mine/` inside the data folder. They are only sent to the two signed-in people and are never part of this repository.
