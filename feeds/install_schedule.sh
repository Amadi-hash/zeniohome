#!/usr/bin/env bash
# Install automatic Zenio Home feed sync on this local machine (cron).
# Runs both sources every 6 hours. Artemest failures (rate-limit) keep last-good rows.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CRON_LINE="0 */6 * * * cd $ROOT && python3 feeds/sync_feeds.py --limit 300 >> feeds/sync.log 2>&1"
if crontab -l 2>/dev/null | grep -q "zeniohome.*sync_feeds"; then
  echo "Schedule already installed:"
  crontab -l | grep sync_feeds
else
  (crontab -l 2>/dev/null; echo "$CRON_LINE") | crontab -
  echo "Installed automatic sync (every 6 hours):"
  echo "  $CRON_LINE"
fi
echo "Manual run anytime:  python3 feeds/sync_feeds.py"
echo "Continuous local daemon instead:  python3 feeds/sync_feeds.py --watch 21600"
