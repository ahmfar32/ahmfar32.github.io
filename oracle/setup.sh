#!/usr/bin/env bash
# Mightycraft — install the real Paper 26.4 server on an Oracle Always Free VM.
# Ubuntu 24.04 (ARM64 or x86_64). Run as the default 'ubuntu' user:
#
#   curl -fsSL https://raw.githubusercontent.com/ahmfar32/ahmfar32.github.io/main/oracle/setup.sh | bash
#
# In Oracle's cloud console you must also open TCP/UDP 25565 in the VM's
# ingress security rules. Everything else is installed here.
set -euo pipefail

ROOT="$HOME/mightycraft"
TOKEN="${MIGHTY_CONSOLE_TOKEN:-mct_25802580_mighty_real_console}"
SITE="${MIGHTY_SITE:-https://mightycraft.ahmfar32.workers.dev}"
RAW="${MIGHTY_RAW:-https://raw.githubusercontent.com/ahmfar32/ahmfar32.github.io/main/oracle}"

echo "==> system packages"
sudo apt-get update -y
sudo apt-get install -y curl wget unzip ca-certificates nodejs npm iptables

case "$(uname -m)" in
  aarch64|arm64) JDK_ARCH='aarch64'; CF_ARCH='arm64' ;;
  x86_64)        JDK_ARCH='x64';     CF_ARCH='amd64' ;;
  *) echo "Unsupported CPU architecture: $(uname -m)" >&2; exit 1 ;;
esac

echo "==> Java 25 ($JDK_ARCH)"
if ! java -version 2>&1 | grep -q 'version "25'; then
  JDK_TAR="$HOME/temurin25.tar.gz"
  curl -fL --retry 3 -o "$JDK_TAR" \
    "https://api.adoptium.net/v3/binary/latest/25/ga/linux/${JDK_ARCH}/jdk/hotspot/normal/eclipse"
  sudo mkdir -p /opt/java
  sudo tar -xzf "$JDK_TAR" -C /opt/java --strip-components=1
  sudo ln -sf /opt/java/bin/java /usr/local/bin/java
  rm -f "$JDK_TAR"
fi

echo "==> directories"
mkdir -p "$ROOT/server" "$ROOT/tools" "$ROOT/state" "$ROOT/logs"

echo "==> Paper 26.4 build 67"
if [ ! -s "$ROOT/server/paper.jar" ]; then
  curl -fL --retry 3 -o "$ROOT/server/paper.jar" \
    'https://api.papermc.io/v2/projects/paper/versions/26.4/builds/67/downloads/paper-26.4-67.jar'
fi

echo "==> saved world + panel-editable config"
if [ ! -d "$ROOT/server/world" ]; then
  curl -fL --retry 3 -o /tmp/mightycraft-server-bundle.zip "$RAW/data/server-bundle.zip"
  unzip -o -q /tmp/mightycraft-server-bundle.zip -d "$ROOT/server"
  rm -f /tmp/mightycraft-server-bundle.zip
fi

echo "==> cracked/offline server.properties"
if [ ! -s "$ROOT/server/server.properties" ]; then
  cat > "$ROOT/server/server.properties" <<'EOF'
#Minecraft server properties
motd=Mightycraft Real Server 26.4
max-players=30
gamemode=survival
difficulty=easy
pvp=true
allow-flight=false
online-mode=false
enforce-secure-profile=false
white-list=false
level-seed=Mightycraft
spawn-protection=0
view-distance=8
simulation-distance=6
enable-rcon=true
rcon.port=25575
rcon.password=MightyRcon2580
server-port=25565
query.port=25565
enable-query=true
use-native-transport=true
EOF
fi
printf 'eula=true\n' > "$ROOT/server/eula.txt"

echo "==> console bridge + cloudflared"
curl -fL --retry 3 -o "$ROOT/console.cjs" "$RAW/console.cjs"
chmod 644 "$ROOT/console.cjs"
if [ ! -x "$ROOT/tools/cloudflared" ]; then
  curl -fL --retry 3 -o "$ROOT/tools/cloudflared" \
    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}"
  chmod +x "$ROOT/tools/cloudflared"
fi

echo "==> allow the console bridge to restart Minecraft without a password"
printf '%s\n' 'ubuntu ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart mightycraft-minecraft, /usr/bin/systemctl stop mightycraft-minecraft, /usr/bin/systemctl start mightycraft-minecraft' \
  | sudo tee /etc/sudoers.d/mightycraft >/dev/null
sudo chmod 440 /etc/sudoers.d/mightycraft

echo "==> systemd units"
for unit in mightycraft-firewall mightycraft-minecraft mightycraft-console mightycraft-cftunnel; do
  curl -fL --retry 3 -o "/tmp/${unit}.service" "$RAW/systemd/${unit}.service"
  sudo install -m 644 "/tmp/${unit}.service" "/etc/systemd/system/${unit}.service"
  sudo systemctl enable "$unit"
  rm -f "/tmp/${unit}.service"
done
sudo systemctl daemon-reload

echo "==> start services"
for unit in mightycraft-firewall mightycraft-minecraft mightycraft-console mightycraft-cftunnel; do
  sudo systemctl restart "$unit"
done

echo "==> publish public join address"
IP="$(curl -fsS --retry 5 https://api.ipify.org)"
curl -fsS -X POST "$SITE/api/mighty/join-address" \
  -H 'Content-Type: application/json' -H "x-mighty-token: $TOKEN" \
  -d "{\"address\":\"${IP}:25565\"}"
echo

echo "==> status"
sudo systemctl --no-pager --lines=6 status mightycraft-minecraft mightycraft-console mightycraft-cftunnel || true

cat <<EOF

DONE.
Join address: ${IP}:25565
Panel: ${SITE}
Login: mightmess150@gmail.com / 25802580

If players cannot connect, open TCP and UDP port 25565 in the Oracle VM's
ingress security list. The VM stays online; your PC can be switched off.
EOF
