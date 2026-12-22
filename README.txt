ASHISH RENT A CAR – website + admin panel

1. Install Node.js 18+ on your server (nodejs.org).
2. Upload this whole folder (server.js, index.html, admin.html, data.json, images/).
3. Start:   ADMIN_PASSWORD="choose-a-long-password" node server.js
   (Windows PowerShell:  $env:ADMIN_PASSWORD="..." ; node server.js)
4. Website:  http://your-domain/      Admin:  http://your-domain/admin

Use HTTPS (Render, Railway, or a VPS with Nginx + Let's Encrypt) so your password is encrypted.
Keep the images/ folder and data.json between deploys: they hold your edits and photos.
