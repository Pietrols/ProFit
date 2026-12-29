# Running the ProFit server

One Oracle Cloud server runs three containers: PostgreSQL, the API and Caddy, which fetches and renews
the HTTPS certificate by itself. Everything is in `deploy/`.

**Status:** the built server, its migrations and the backup and restore steps were run here against a real
PostgreSQL. The Docker images could not be downloaded in that environment, so the first
`docker compose up` on the server is also the first real test of the containers.

## 1. Before you start

- An Ubuntu server with Docker Engine and the compose plugin (docs.docker.com/engine/install/ubuntu).
- A domain or subdomain whose DNS `A` record points at the server's public address.
- Ports 80 and 443 open in **both** places Oracle blocks them: the network's security list in the Oracle
  console, and the firewall on the server. Oracle's Ubuntu images reject everything except SSH:

  ```bash
  sudo iptables -I INPUT 5 -p tcp -m multiport --dports 80,443 -j ACCEPT
  sudo netfilter-persistent save
  ```

  Check with `sudo iptables -L INPUT --line-numbers` that the new line stands above the REJECT line.

## 2. First start

```bash
git clone https://github.com/Pietrols/profit.git && cd profit/deploy
cp .env.example .env && chmod 600 .env
nano .env                       # every value explained in the file
docker compose up -d --build
docker compose logs -f api      # "Migrations applied." then "ProFit API listening"
```

Then open `https://YOUR_DOMAIN/health` and `https://YOUR_DOMAIN/privacy` on a phone using mobile data.

The server refuses to start in production with a weak secret, developer sign-in switched on, or no
support email, and says which one in the log.

## 3. Backups and clean-up

Run `crontab -e` and add (times are the server's own):

```
15 2 * * * $HOME/profit/deploy/backup.sh >> $HOME/profit-backup.log 2>&1
45 2 * * * cd $HOME/profit/deploy && docker compose exec -T api node dist/scripts/clean-media.js >> $HOME/profit-backup.log 2>&1
```

A backup is one folder with the database and the photos. Copies older than 30 days are removed, which is
what the privacy policy promises.

**A backup on the same server does not survive losing the server.** Copy the folder somewhere else at
least weekly, for example from your Mac: `rsync -a SERVER:profit-backups/ ~/profit-backups/`.

**Try a restore before you have users:** `deploy/restore.sh ~/profit-backups/<date>`. It asks you to type
RESTORE, because it replaces everything.

## 4. Updating

```bash
cd ~/profit && deploy/backup.sh && git pull && cd deploy && docker compose up -d --build
```

Migrations run at start and only go forward. To go back to an older version, restore the backup too.

## 5. Looking after it

| Task | Command (in `deploy/`) |
|---|---|
| Is it healthy? | `docker compose ps` |
| Server errors | `docker compose logs api \| grep '"level":50'` |
| Problems the app reported | `docker compose logs api \| grep 'app error'` |
| Reports from users | `docker compose exec api node dist/scripts/moderate.js` |
| Remove a reported plan | `docker compose exec api node dist/scripts/moderate.js remove-share <report>` |
| Hide a reported person | `docker compose exec api node dist/scripts/moderate.js remove-person <report>` |
| Nothing wrong | `docker compose exec api node dist/scripts/moderate.js close <report>` |

A free uptime monitor pointed at `/health` tells you when the server is down before your gym does.

## 6. Choosing the coach

Fill in the four `COACH_` values in `.env` (prices and reasoning: D72) and run `docker compose up -d`.
The privacy policy then names that company by itself. Leave them empty and the app says there is no coach.
