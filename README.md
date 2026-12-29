# familygram

1. supabase.com → новый проект → SQL Editor → выполнить `supabase.sql`.
2. Authentication → Sign In / Providers → ВЫКЛЮЧИТЬ "Allow new users to sign up" (иначе войти сможет чужой).
3. Authentication → Users → Add user (Auto Confirm) для каждого члена семьи.
4. Вписать URL и anon key в `www/config.js`.
5. GitHub: Settings → Pages → Source: GitHub Actions.
6. Залить все файлы (включая папку `.github`) в ветку main.
7. APK: Actions → build → артефакт `familygram-apk`.

Управление: нажатие на сообщение — ответить; долгое нажатие / правая кнопка — удалить своё.
