# 🚀 XQ Chrome Portable Manager

<p align="center">

<img src="https://img.shields.io/badge/Node.js-Express-339933?logo=node.js">
<img src="https://img.shields.io/badge/Platform-Ubuntu-orange">
<img src="https://img.shields.io/badge/Chrome-Portable-blue?logo=googlechrome">
<img src="https://img.shields.io/badge/License-MIT-green">
<img src="https://img.shields.io/badge/Status-Active-success">

</p>

> **A modern Chrome Workspace & Portable Profile Management Platform.**

XQ Chrome Portable Manager is an advanced Chrome profile management platform that allows users to create, manage, backup, clone, share, and launch completely isolated Chrome workspaces.

Unlike the default Chrome profile system, every Workspace is fully independent and portable, making it suitable for teams, organizations, communities, education, testing, automation, and shared environments.

---

# ✨ Features

## 🖥️ Multiple Independent Chrome Profiles

Each Chrome Workspace is completely isolated.

Every profile has its own:

- ✅ Google Account
- ✅ Cookies
- ✅ LocalStorage
- ✅ IndexedDB
- ✅ Cache
- ✅ Extensions
- ✅ Passwords
- ✅ History
- ✅ Bookmarks
- ✅ Downloads
- ✅ Sessions
- ✅ Preferences
- ✅ Themes
- ✅ Startup Pages
- ✅ Homepage
- ✅ User Scripts

No data is shared between workspaces.

---

# 📦 Workspace System

A Workspace is much more than a Chrome profile.

```
Workspace
│
├── Profile
├── Bookmarks
├── Extensions
├── Cookies
├── Local Storage
├── IndexedDB
├── Session
├── Passwords
├── History
├── Cache
├── Downloads
├── Preferences
├── Settings
├── Theme
├── Homepage
├── Startup Pages
└── Metadata
```

A Workspace represents a complete browser environment.

---

# 🌐 Workspace Sharing

One of the core features of XQ Chrome Manager.

```
Workspace
      │
Publish
      │
Generate Share Code
      │
──────────── LAN ────────────
      │
Member joins using Code
      │
Clone Workspace
      │
Launch Chrome
```

Users can quickly distribute prepared browser environments without manually configuring Chrome.

---

# 🔥 Portable Chrome

Each workspace launches Chrome using:

```
--user-data-dir=<workspace>
```

Every instance is:

- Independent
- Portable
- Isolated
- No interference with system Chrome

Users can run dozens or even hundreds of Chrome instances.

---

# 💾 Backup & Restore

Built-in support for:

- Workspace Backup
- Workspace Restore
- ZIP Export
- ZIP Import

Backup preserves the entire browser environment.

---

# 📡 Real-time Dashboard

Built with

- Socket.IO
- Express
- EJS

Dashboard supports realtime updates including:

- Activity Logs
- Workspace Status
- Running Chrome
- Share Sessions
- Profile Events

No page refresh required.

---

# 📂 Project Structure

```
.
├── app.mjs
├── config/
├── launcher/
├── data/
│
├── chrome_profiles/
├── realtime/
├── shares.json
├── profiles.json
│
└── src
    ├── public
    ├── server
    │
    ├── routes
    ├── services
    ├── middlewares
    ├── utils
    └── config
```

---

# ⚙️ Technology Stack

Backend

- Node.js
- Express
- Socket.IO
- EJS
- Express Session
- Multer
- Archiver
- UUID

Frontend

- HTML5
- CSS3
- JavaScript
- EJS

Platform

- Ubuntu
- Linux

Browser

- Google Chrome

---

# 🚀 Getting Started

## Clone

```bash
git clone https://github.com/yourname/xq-chrome-manager.git

cd xq-chrome-manager
```

Install

```bash
npm install
```

Run

```bash
npm start
```

or

```bash
node app.mjs
```

Open

```
http://localhost:3000
```

---

# 📋 Main Modules

Current modules include

- Dashboard
- Chrome Launcher
- Workspace Manager
- Profile Manager
- Share Manager
- Backup Manager
- Settings
- Authentication
- Realtime Activity
- Session Tracker

---

# 🔒 Security

- Workspace Isolation
- Password Authentication
- Independent User Data
- Session Protection
- Local Storage Isolation
- Secure Workspace Sharing

---

# 🌍 Typical Use Cases

Ideal for

- Teams
- Organizations
- Businesses
- Communities
- Computer Labs
- Training Centers
- QA Testing
- Automation
- Development
- Multiple Google Accounts
- Social Media Management
- Digital Marketing
- Affiliate Marketing

---

# 📈 Future Roadmap

## Version 5

- Multi-user permission system
- Role Based Access Control (RBAC)
- Workspace Templates
- Workspace Version History
- Workspace Snapshot
- Workspace Synchronization
- Workspace Marketplace

---

## Version 6

- Remote Workspace Management
- Multi-Server Support
- Cluster Management
- Docker Deployment
- REST API
- WebSocket API
- Workspace Analytics

---

## Version 7

Cloud Platform

- Workspace Cloud Backup
- Cloud Sync
- Cloud Share
- Multi Device
- Auto Update
- Browser Health Monitor

---

# 🎯 Project Goals

Build an enterprise-grade Chrome Workspace Management Platform.

Provide a modern solution for managing hundreds of isolated Chrome environments while making deployment, sharing, backup, and collaboration simple and efficient.

---

# ❤️ Why XQ Chrome Manager?

✔ Unlimited Chrome Workspaces

✔ Fully Portable

✔ Independent Browser Environment

✔ Fast Workspace Sharing

✔ Backup & Restore

✔ Realtime Dashboard

✔ Lightweight Architecture

✔ Easy Deployment

✔ Modern UI

✔ Ready for Enterprise Expansion

---

# 📄 License

MIT License

---

# 🤝 Contributing

Contributions, issues and feature requests are welcome.

If you have ideas to improve the project, feel free to submit a Pull Request or open an Issue.

---

# ⭐ Support

If you like this project, please give it a ⭐ on GitHub.

Your support motivates future development.

---

<p align="center">
Made with ❤️ using Node.js • Express • Socket.IO • Google Chrome
</p>
