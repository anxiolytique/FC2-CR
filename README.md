# FC2-CR
## FC2-CR server
reminder that you don't have to use this if you think it's unnecessary/bad/whatever

if this is released please go to forums if there's any issue/feedback

this has been tested using Debian 12/HestiaCP

## Requirements

1. Script being properly setup through earth.
2. Node.js 18+ installed on your server.
3. Server actually running.
4. Some map .pngs in /maps otherwise it's kinda useless.

## Setting up

1. Download the files onto your server.

2. /radar/ and /api/ requests need to be forwarded to our server which is listening on port 3000, this can be done in a few ways depending on what your server actually uses.

**cPanel / Apache** (add to your .htaccess) : 
```
# Requires mod_proxy and mod_proxy_http
RewriteEngine On
RewriteRule ^radar/(.*)$ http://127.0.0.1:3000/radar/$1 [P,L]
RewriteRule ^api/(.*)$ http://127.0.0.1:3000/api/$1 [P,L]
```

**nginx** (inside your server block) :
```nginx
location /radar/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
(configs are usually found under ```/home/USER/conf/web/DOMAIN/```, look for ```nginx.ssl.conf``` or ```nginx.conf```) 

Reload nginx after editing: ```sudo systemctl reload nginx```

## Run the server and make sure it stays running.

Now let's create a systemd service to run the server in the background and make sure it restarts in case of a machine crash/reboot.

```sudo touch /etc/systemd/system/cloud-radar.service```

And now let's paste this into the file we just made:

```ini
[Unit]
Description=Cloud Radar Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/cloud_radar_server
ExecStart=/usr/bin/node server.js
Restart=on-failure
Environment=PORT=3000
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Make sure to replace ```/path/to/cloud_radar_server``` with the actual FC2-CR server path.

Enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable cloud-radar
sudo systemctl start cloud-radar
```

## Done, kinda

If your lua settings are correct and the server is running without issues you should see your unique, shareable link in the console when starting Omega: 

```[cloud_radar.lua] Cloud Radar: Session started. Open: https://YOURDOMAIN/radar/66e64b2c33706b618bb74ccc```

There's some settings on the radar page itself, play with it if you want. This has been done in about an hour and is vibe coded to hell, judge all you want.

Maybe I'll update this, probably not, this was just made because I needed it, expand upon it if you feel it's necessary.
