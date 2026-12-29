# 🚀 DevBox Pro v1.0.10

**Patch Release | Portable & startup splash screens, Python/Django fixes, and Retry Installation support**

---

## 🆕 What's New in v1.0.10

### ✨ Startup & Portable Loading Experience
- **Portable Extraction Splash Screen**: Added a native Windows splash screen (`build/splash.bmp`) shown immediately while the portable `.exe` extracts.
- **Startup Loading Window**: Added a lightweight frameless loading indicator when DevBox Pro starts (both Installer and Portable builds) until the main window is ready.

### 🐍 Python & Django Reliability Fixes
- **Automatic `pip` & `sys.path` Repair on Windows**: Automatically uncomments `import site` in `python3XX._pth`, installs `sitecustomize.py` so the project working directory and `PYTHONPATH` are included on `sys.path`, and bootstraps `pip` if missing.
- **Reserved Django Package Name Guard**: Automatically appends `_project` when a Django project name conflicts with `django` or a Python standard library module (e.g., `django` → `django_project`).
- **Auto-Synced Python App Port**: Automatically keeps `pythonStartCommand` (Django `runserver` / FastAPI `uvicorn --port`) in sync with auto-incremented `appPort` values to prevent Nginx `502 Bad Gateway` mismatches.

### 🔄 Installation Modal Improvements
- **Retry Installation**: Added a one-click **Retry Installation** button to the Installation Issue modal for all frameworks and languages, automatically cleaning up partial folders before retrying.
- **Accurate Framework Hints & Pre-Creation Errors**: Added WordPress-specific troubleshooting hints (instead of `composer install`) and clearer messaging when a project fails validation before creation.

---

## Previous Highlights (v1.0.9)

### 🐹 Go Programming Language Support
- **Multi-Version Go Binaries**: Download and manage **Go 1.24, 1.25, 1.26, and 1.27** side by side directly from the **Binary Manager → Language** tab.
- **Portable `GOROOT` & CLI Shims**: Automatically configures isolated `GOROOT` paths and direct terminal shims for `go` and `gofmt` with per-project version detection.
- **Safe In-Place Upgrades & Custom Imports**: Supports one-click patch upgrades while preserving custom `go.env` configuration, plus manual `.zip`/`.tar.gz` archive imports.

### 🦀 Rust Programming Language & Cargo Toolchain Support
- **Standalone Multi-Version Rust Toolchains**: Download and manage **Rust 1.99, 1.100, and 1.101** (`rustc`, `cargo`, `rustfmt`, `rust-std`) from the **Binary Manager → Language** tab.
- **Zero-Dependency Windows Portability**: Uses the standalone `x86_64-pc-windows-gnu` toolchain with bundled `rust-mingw`, allowing Rust projects to compile on Windows without requiring Visual Studio Build Tools.
- **Isolated `CARGO_HOME` & CLI Shims**: Keeps Cargo caches, custom binaries, and `config.toml` isolated per toolchain version, preserves `cargo-home/` during in-place upgrades, and installs direct `rustc` and `cargo` terminal shims.

### 📦 Enhanced Binary Manager & Progress Tracking
- **Live Speed, ETA & Inline Controls**: Displays real-time download speed, ETA, collapsed card download badges, and inline cancel, retry, and dismiss actions.
- **Cleaner Safe Update Progress**: Suppresses duplicate background progress bars while the Safe Update modal is open and updating.
- **Automated Upstream Manifest Updates**: Binary manifest updated to `v1.1.11` with PHP 8.6 and automated Go and Rust release tracking alongside PHP, Node.js, Python, databases, and tunnel tools.

### 🛡️ Service Hardening & Main-Process Optimizations
- **Hardened Service Management**: Improved service lifecycle reliability, startup/shutdown handling, and binary conflict checks.
- **Optimized Core IPC & Managers**: Streamlined main-process IPC handlers and core service managers for snappier app responsiveness.

---

## ✨ All Features

### 🐘 Multi-PHP Version Support
- PHP 7.4, 8.0, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6 – run any version side by side
- Per-project PHP version selection with compatibility validation
- Built-in php.ini editor for easy configuration

### 🌐 Web Servers
- **Nginx** 1.26 & 1.28 – high performance, low memory footprint
- **Apache** 2.4 – full .htaccess support, mod_rewrite included
- Automatic virtual host configuration
- HTTP & HTTPS support for every project

### 📦 Embedded Services
| Service | Versions |
|---------|----------|
| MySQL | 8.0, 8.4 |
| MariaDB | 10.11, 11.4 |
| Redis | 7.2, 7.4 |
| Node.js | 16, 18, 20 (LTS), 22, 24 |
| PostgreSQL | 14, 15, 16, 17 |
| MongoDB | 6.0, 7.0, 8.0 |
| Python | 3.10, 3.11, 3.12, 3.13 |
| Go | 1.24, 1.25, 1.26, 1.27 |
| Rust | 1.99, 1.100, 1.101 |
| SQLite | 3 (embedded) |
| MinIO | Latest |
| Memcached | 1.6 |
| Mailpit | Latest |
| phpMyAdmin | Latest |
| Composer | Latest |

### 💾 Database Management
- Create, drop, import, and export databases
- Supports `.sql` and `.gz` compressed files
- Progress tracking for large operations
- Quick access to phpMyAdmin

### 🔐 SSL & Domains
- Automatic SSL certificate generation
- One-click certificate trust
- `.test` domain support (e.g., `myproject.test`)

### 🎯 Framework Support
- **Laravel** – fresh installation with Composer, app key, npm
- **WordPress** – automatic download and setup
- **Symfony** – console commands ready
- **Node.js** – first-class Node.js project support with Nginx proxy
- **Custom PHP** – works with any PHP application

### 🌐 Local Network Project Sharing
- Share projects across your local network
- Enable/disable per project with a simple toggle

### 🔗 Git Clone Repository
- Clone from GitHub, GitLab, Bitbucket
- Support for public repos, Personal Access Tokens, and SSH keys
- Built-in SSH Key Management

### 💻 Terminal Commands
Use `php`, `npm`, `node`, `composer`, `mysql`, `mysqldump`, `python`, `go`, `gofmt`, `rustc`, and `cargo` directly from any terminal:

```bash
cd C:\Projects\my-laravel-app

php artisan migrate      # Uses project's PHP version automatically
composer install         # Uses correct PHP for Composer
npm install              # Uses project's Node.js version
go version               # Uses project's Go version with isolated GOROOT
cargo build              # Uses project's Rust toolchain with isolated CARGO_HOME
mysql -u root            # Connects using the active MySQL/MariaDB version
mysqldump -u root mydb > backup.sql  # Dump with the active DB version
```

---

## 📥 Downloads

| File | Description |
|------|-------------|
| **DevBox-Pro-Setup-1.0.10.exe** | Installer version (recommended) |
| **DevBox-Pro-1.0.10.exe** | Portable version – no installation required |

> **Security & Code Signing Note:** These `.exe` binaries are built automatically from this repository via **GitHub Actions** (`.github/workflows/release.yml`). Because they are not code-signed yet, Windows SmartScreen may show an "Unknown publisher" prompt on first launch—click **More info → Run anyway**, or inspect the GitHub Actions build logs / build from source.

### System Requirements (Windows)
- **OS**: Windows 10/11 (64-bit)
- **RAM**: 4GB minimum, 8GB recommended
- **Disk**: 2GB for app + space for binaries
- **Runtime**: Installer builds can bundle and silently run `vcredist/VC_redist.x64.exe` to install or repair the Microsoft Visual C++ Redistributable

---

## 🚀 Getting Started

1. **Download** the installer or portable version
2. **Run** DevBox Pro
3. Open **Binary Manager** and download the components you need
4. Click **"+ New Project"** to create your first project
5. Start coding!

---

## 🐛 Known Issues

- First launch may take a few seconds while initializing
- Windows Defender may prompt for firewall access on first service start

---

## 📣 Report Issues & Feedback

- 🐛 **Issues**: [GitHub Issues](https://github.com/JeffGepiga/DevBoxPro/issues)
- 💬 **Discussions**: [GitHub Discussions](https://github.com/JeffGepiga/DevBoxPro/discussions)
- 📧 **Email**: jeffreygepiga27@gmail.com

---

<p align="center">
  Made with ❤️ for PHP developers
</p>
