# Support Cheatsheet — Offline Android App (Zero Cost)

Built from all 5 documents in your Google Drive **Support cheatsheet** folder:
1. Software & Systems Support Troubleshooting Cheat Sheet (27 full Linux & Windows playbooks)
2. Software Support & Incident Triage Cheat Sheet + Appendix A Stack Runbooks (50 IF-decision trees covering FastAPI, SQLite WAL, PostgreSQL RLS, Cloudflare/Nginx, systemd & Ollama)
3. 2nd-Line Linux, Bash, Networking & Cloud Troubleshooting + Top 5 Masquerade Traps
4. 1st-to-2nd Line Troubleshooting Checklist (6 domains: IAM/Entra, Network/DNS, Endpoints, Apps/SaaS, Cloud/Email, Security)
5. 1st-to-2nd Line Ticket Escalation Template, 60-Second Fast-Track Bypass & Anti-Ping-Pong Rulebook

## Zero-Cost Paths to Install on Your Pixel 6 Pro

### Path A — Real Signed Android APK via Free GitHub Actions (Recommended, Zero Android Studio)
1. Create a new GitHub repo (e.g., `support-cheatsheet-app`) and push the extracted contents of this folder to `main`.
2. *(Optional for seamless future updates)* Run `./scripts/generate_keystore.sh` on your Ubuntu mini PC and add the 4 secrets (`SIGNING_KEYSTORE_B64`, `SIGNING_KEYSTORE_PASSWORD`, `SIGNING_KEY_ALIAS`, `SIGNING_KEY_PASSWORD`) under **Repo Settings -> Secrets and variables -> Actions**. If you skip this step, GitHub Actions still builds and signs a working APK automatically with a one-time key!
3. Open the **Actions** tab on GitHub -> click **Build Signed Android APK (Zero Cost)** -> download the `support-cheatsheet-apk` artifact (`support-cheatsheet-v1.0.0.apk`).
4. Transfer to your Pixel 6 Pro (or download directly in Chrome on the phone), tap the APK, allow *Install unknown apps* once, and install.
   - Or sideload over USB/ADB from Ubuntu/Termux:
     ```bash
     adb install -r support-cheatsheet-v1.0.0.apk
     ```

### Path B — 2-Minute Instant Offline App (Free GitHub Pages PWA)
1. Enable **GitHub Pages** on your repo pointing at `app/src/main/assets/www/` (or drop that folder into Cloudflare Pages / Netlify free tier).
2. Open the HTTPS URL in Chrome on your Pixel 6 Pro -> tap **Menu (⋮) -> Add to Home screen -> Install app**.
3. The Service Worker (`sw.js`) caches every file locally for 100% offline use with a native home-screen icon.

## Verification & Rollback
- **Verify APK signature:** `apksigner verify --print-certs support-cheatsheet-v1.0.0.apk`
- **Rollback / Uninstall from Pixel 6 Pro:** `adb uninstall com.tmcl.supportcheatsheet` (or long-press app icon -> Uninstall).
