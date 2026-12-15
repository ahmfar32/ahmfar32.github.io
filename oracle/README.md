# Mightycraft على Oracle Always Free

الهدف: السيرفر الحقيقي يشتغل على VM مجانية دائمة، وجهازك يتقفل تماماً. الموقع والـ API على Cloudflare Workers + D1، والملفات/السكربتات على GitHub.

## 1) اعمل VM

1. سجّل في Oracle Cloud (Always Free).
2. Create VM instance:
   - Image: Ubuntu 24.04
   - Shape: VM.Standard.A1.Flex (ARM) — 4 OCPU / 24 GB مجاني
   - Boot volume: 50 GB
3. في **Ingress Rules** للـ subnet، افتح:
   - TCP `25565` من `0.0.0.0/0`
   - UDP `25565` من `0.0.0.0/0`
4. حمّل الـ SSH private key وادخل:
   ```bash
   ssh -i key.key ubuntu@IP_OF_VM
   ```

## 2) ثبّت السيرفر بأمر واحد

داخل الـ VM:

```bash
curl -fsSL https://raw.githubusercontent.com/ahmfar32/ahmfar32.github.io/main/oracle/setup.sh | bash
```

السكربت بيعمل الآتي:
- يثبّت Java 25 و Paper 26.4 build 67.
- يفك ملف `oracle/data/server-bundle.zip` (العالم + الإعدادات + البلوجنز).
- يشغّل Paper على `25565` و RCON على `25575` (داخلي فقط).
- يشغّل `console.cjs` على `127.0.0.1:8788` ويعمل cloudflared quick tunnel له.
- ينشر عنوان اللعب في D1، وكونسول اللوحة بيتحدث تلقائياً.

## 3) بعد ما يخلص

افتح الموقع:
https://mightycraft.ahmfar32.workers.dev

ادخل بـ:
`mightmess150@gmail.com` / `25802580`

عنوان اللعب هيظهر في اللوحة تلقائياً (مثال `152.67.xx.xx:25565`). لو ما ظهرش، اعمل:

```bash
curl -fsS https://api.ipify.org
```

وتأكد إن ports 25565 مفتوحة في Oracle Ingress Rules.

## 4) إدارة الخدمات على VM

```bash
sudo systemctl status mightycraft-minecraft
sudo systemctl restart mightycraft-minecraft
sudo systemctl status mightycraft-console
sudo systemctl status mightycraft-cftunnel
sudo journalctl -u mightycraft-minecraft -f
```

## ملاحظات

- الكراك مفعّل: `online-mode=false`, `enforce-secure-profile=false`, `white-list=false`.
- أي تعديل من اللوحة (MOTD / Max Players / Files / Console / Power) بينفّذ على الـ VM عبر الـ bridge.
- لو الـ VM اتوقفت ورجعت، عنوان الكونسول يتغير تلقائياً ويتسجل في D1. لو عنوان اللعب اتغير، `console.cjs` بينشره تلقائياً كل دقيقة.
- ملفات السيرفر مخزّنة على GitHub في `oracle/data/server-bundle.zip` وعلى الـ VM في `~/mightycraft/server`.
