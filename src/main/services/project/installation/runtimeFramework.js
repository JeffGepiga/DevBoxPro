const path = require('path');
const fs = require('fs-extra');
const childProcess = require('child_process');
const { ensureWindowsPythonEnvironment } = require('../../../utils/PythonUtils');

function runProcess(command, args, options, sendOutput) {
  return new Promise((resolve, reject) => {
    const proc = childProcess.spawn(command, args, {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stderr = '';
    proc.stdout.on('data', (data) => sendOutput(data.toString(), 'stdout'));
    proc.stderr.on('data', (data) => {
      const text = data.toString();
      stderr += text;
      sendOutput(text, 'stderr');
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr.trim() || `Command exited with code ${code}`));
      }
    });

    proc.on('error', reject);
  });
}

const RESERVED_PYTHON_MODULES = new Set([
  'django', 'test', 'tests', 'site', 'app', 'code', 'email', 'http', 'json',
  'logging', 'os', 'sys', 'time', 'math', 'types', 'typing', 'unittest',
  'venv', 'pip', 'setuptools', 'wheel', 'builtins', 'abc', 'ast', 'asyncio',
  'collections', 'concurrent', 'configparser', 'contextlib', 'copy', 'csv',
  'ctypes', 'datetime', 'decimal', 'enum', 'functools', 'glob', 'hashlib',
  'html', 'importlib', 'inspect', 'io', 'itertools', 'locale', 'mimetypes',
  'multiprocessing', 'operator', 'pathlib', 'pickle', 'platform', 'pprint',
  'queue', 'random', 're', 'secrets', 'shutil', 'signal', 'socket', 'sqlite3',
  'ssl', 'stat', 'statistics', 'string', 'struct', 'subprocess', 'tempfile',
  'threading', 'traceback', 'urllib', 'uuid', 'warnings', 'weakref', 'xml',
  'zipfile', 'zlib',
]);

function sanitizeIdentifier(name, fallback = 'app') {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+/g, '_')
    .replace(/_$/, '');
  return cleaned || fallback;
}

function sanitizeDjangoPackageName(name, fallback = 'mysite') {
  const base = sanitizeIdentifier(name, fallback);
  return RESERVED_PYTHON_MODULES.has(base) ? `${base}_project` : base;
}

function sanitizeSlug(name, fallback = 'app') {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

module.exports = {
  async installPythonFramework(project, mainWindow = null) {
    const sendOutput = (text, type) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:output', {
          projectId: 'installation',
          text,
          type,
        });
      }
    };

    const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
    const pythonVersion = project.services?.pythonVersion || '3.13';
    const resourcePath = this.getResourcesPath();
    const pythonDir = path.join(resourcePath, 'python', pythonVersion, platform);
    const pythonExe = path.join(pythonDir, platform === 'win' ? 'python.exe' : path.join('bin', 'python3'));
    const scriptsDir = path.join(pythonDir, platform === 'win' ? 'Scripts' : 'bin');
    const framework = (project.pythonFramework || 'django').toLowerCase();
    const port = project.appPort || 8000;

    await fs.ensureDir(project.path);

    if (await fs.pathExists(pythonExe)) {
      await ensureWindowsPythonEnvironment(pythonDir, pythonVersion);
      const pipPkgDir = path.join(pythonDir, 'Lib', 'site-packages', 'pip');
      if (platform === 'win' && !await fs.pathExists(pipPkgDir) && this.managers?.binaryDownload?.bootstrapPip) {
        sendOutput('Bootstrapping pip for Python...', 'info');
        await this.managers.binaryDownload.bootstrapPip(pythonDir, platform, `python-${pythonVersion}`);
      }
    }

    const env = {
      ...process.env,
      PYTHONUNBUFFERED: '1',
      PATH: `${pythonDir}${path.delimiter}${scriptsDir}${path.delimiter}${process.env.PATH || ''}`,
    };

    if (framework === 'django') {
      const pkgName = sanitizeDjangoPackageName(project.name, 'mysite');
      sendOutput(`Scaffolding Django project "${pkgName}" with Python ${pythonVersion}...`, 'info');

      if (await fs.pathExists(pythonExe)) {
        sendOutput('$ python -m pip install django', 'command');
        await runProcess(pythonExe, ['-m', 'pip', 'install', 'django'], { cwd: project.path, env }, sendOutput);

        sendOutput(`$ python -m django startproject ${pkgName} .`, 'command');
        await runProcess(pythonExe, ['-m', 'django', 'startproject', pkgName, '.'], { cwd: project.path, env }, sendOutput);

        const settingsPath = path.join(project.path, pkgName, 'settings.py');
        if (await fs.pathExists(settingsPath)) {
          let settingsContent = await fs.readFile(settingsPath, 'utf8');
          settingsContent = settingsContent.replace(
            /ALLOWED_HOSTS\s*=\s*\[\s*\]/,
            `ALLOWED_HOSTS = ['localhost', '127.0.0.1', '${project.domain || `${pkgName}.test`}']`
          );
          await fs.writeFile(settingsPath, settingsContent, 'utf8');
        }
      }

      await fs.writeFile(path.join(project.path, 'requirements.txt'), 'Django>=5.0\n', 'utf8');
      sendOutput('Django project scaffolded successfully!', 'success');
      return;
    }

    if (framework === 'fastapi') {
      sendOutput(`Scaffolding FastAPI project with Python ${pythonVersion}...`, 'info');
      if (await fs.pathExists(pythonExe)) {
        sendOutput('$ python -m pip install fastapi uvicorn', 'command');
        await runProcess(pythonExe, ['-m', 'pip', 'install', 'fastapi', 'uvicorn'], { cwd: project.path, env }, sendOutput);
      }
      await fs.writeFile(path.join(project.path, 'requirements.txt'), 'fastapi\nuvicorn\n', 'utf8');
      await fs.writeFile(
        path.join(project.path, 'main.py'),
        `from fastapi import FastAPI\n\napp = FastAPI(title="${project.name}")\n\n\n@app.get("/")\ndef read_root():\n    return {"status": "ok", "project": "${project.name}", "framework": "FastAPI"}\n`,
        'utf8'
      );
      sendOutput('FastAPI project scaffolded successfully!', 'success');
      return;
    }

    if (framework === 'flask') {
      sendOutput(`Scaffolding Flask project with Python ${pythonVersion}...`, 'info');
      if (await fs.pathExists(pythonExe)) {
        sendOutput('$ python -m pip install flask', 'command');
        await runProcess(pythonExe, ['-m', 'pip', 'install', 'flask'], { cwd: project.path, env }, sendOutput);
      }
      await fs.writeFile(path.join(project.path, 'requirements.txt'), 'flask\n', 'utf8');
      await fs.writeFile(
        path.join(project.path, 'app.py'),
        `import os\nfrom flask import Flask, jsonify\n\napp = Flask(__name__)\n\n\n@app.get("/")\ndef index():\n    return jsonify(status="ok", project="${project.name}", framework="Flask")\n\n\nif __name__ == "__main__":\n    port = int(os.environ.get("PORT", "${port}"))\n    app.run(host="127.0.0.1", port=port, debug=True)\n`,
        'utf8'
      );
      sendOutput('Flask project scaffolded successfully!', 'success');
      return;
    }

    // Plain Python HTTP server starter
    await fs.writeFile(
      path.join(project.path, 'server.py'),
      `import os\nfrom http.server import HTTPServer, BaseHTTPRequestHandler\n\n\nclass Handler(BaseHTTPRequestHandler):\n    def do_GET(self):\n        self.send_response(200)\n        self.send_header("Content-Type", "text/plain; charset=utf-8")\n        self.end_headers()\n        self.wfile.write(b"Hello from ${project.name} (Python)")\n\n\nif __name__ == "__main__":\n    port = int(os.environ.get("PORT", "${port}"))\n    HTTPServer(("127.0.0.1", port), Handler).serve_forever()\n`,
      'utf8'
    );
    sendOutput('Python starter project created!', 'success');
  },

  async installGoFramework(project, mainWindow = null) {
    const sendOutput = (text, type) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:output', {
          projectId: 'installation',
          text,
          type,
        });
      }
    };

    const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
    const goVersion = project.services?.goVersion || '1.27';
    const resourcePath = this.getResourcesPath();
    const goRoot = path.join(resourcePath, 'go', goVersion, platform);
    const goBinDir = path.join(goRoot, 'bin');
    const goExe = path.join(goBinDir, platform === 'win' ? 'go.exe' : 'go');
    const moduleName = sanitizeSlug(project.name, 'myapp');
    const framework = (project.goFramework || 'nethttp').toLowerCase();
    const port = project.appPort || 8080;

    await fs.ensureDir(project.path);

    const env = {
      ...process.env,
      GOROOT: goRoot,
      PATH: `${goBinDir}${path.delimiter}${process.env.PATH || ''}`,
    };

    sendOutput(`Scaffolding Go project "${moduleName}" (${framework}) with Go ${goVersion}...`, 'info');

    let mainGo = `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n\t"os"\n)\n\nfunc main() {\n\tport := os.Getenv("PORT")\n\tif port == "" {\n\t\tport = "${port}"\n\t}\n\thttp.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {\n\t\tfmt.Fprintf(w, "Hello from ${project.name} (Go)")\n\t})\n\tlog.Printf("Listening on http://127.0.0.1:%s", port)\n\tlog.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))\n}\n`;
    let frameworkPkg = null;

    if (framework === 'gin') {
      frameworkPkg = 'github.com/gin-gonic/gin';
      mainGo = `package main\n\nimport (\n\t"net/http"\n\t"os"\n\n\t"github.com/gin-gonic/gin"\n)\n\nfunc main() {\n\tport := os.Getenv("PORT")\n\tif port == "" {\n\t\tport = "${port}"\n\t}\n\tr := gin.Default()\n\tr.GET("/", func(c *gin.Context) {\n\t\tc.JSON(http.StatusOK, gin.H{"status": "ok", "project": "${project.name}", "framework": "Gin"})\n\t})\n\t_ = r.Run("127.0.0.1:" + port)\n}\n`;
    } else if (framework === 'fiber') {
      frameworkPkg = 'github.com/gofiber/fiber/v2';
      mainGo = `package main\n\nimport (\n\t"log"\n\t"os"\n\n\t"github.com/gofiber/fiber/v2"\n)\n\nfunc main() {\n\tport := os.Getenv("PORT")\n\tif port == "" {\n\t\tport = "${port}"\n\t}\n\tapp := fiber.New()\n\tapp.Get("/", func(c *fiber.Ctx) error {\n\t\treturn c.JSON(fiber.Map{"status": "ok", "project": "${project.name}", "framework": "Fiber"})\n\t})\n\tlog.Fatal(app.Listen("127.0.0.1:" + port))\n}\n`;
    } else if (framework === 'echo') {
      frameworkPkg = 'github.com/labstack/echo/v4';
      mainGo = `package main\n\nimport (\n\t"net/http"\n\t"os"\n\n\t"github.com/labstack/echo/v4"\n)\n\nfunc main() {\n\tport := os.Getenv("PORT")\n\tif port == "" {\n\t\tport = "${port}"\n\t}\n\te := echo.New()\n\te.GET("/", func(c echo.Context) error {\n\t\treturn c.JSON(http.StatusOK, map[string]string{"status": "ok", "project": "${project.name}", "framework": "Echo"})\n\t})\n\te.Logger.Fatal(e.Start("127.0.0.1:" + port))\n}\n`;
    }

    await fs.writeFile(path.join(project.path, 'main.go'), mainGo, 'utf8');

    const goModPath = path.join(project.path, 'go.mod');
    if (await fs.pathExists(goExe)) {
      if (!await fs.pathExists(goModPath)) {
        sendOutput(`$ go mod init ${moduleName}`, 'command');
        await runProcess(goExe, ['mod', 'init', moduleName], { cwd: project.path, env }, sendOutput);
      }
      if (frameworkPkg) {
        sendOutput(`$ go get ${frameworkPkg}`, 'command');
        await runProcess(goExe, ['get', frameworkPkg], { cwd: project.path, env }, sendOutput);
      }
    } else if (!await fs.pathExists(goModPath)) {
      await fs.writeFile(goModPath, `module ${moduleName}\n\ngo ${goVersion}\n`, 'utf8');
    }

    sendOutput('Go project scaffolded successfully!', 'success');
  },

  async installRustFramework(project, mainWindow = null) {
    const sendOutput = (text, type) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:output', {
          projectId: 'installation',
          text,
          type,
        });
      }
    };

    const rustVersion = project.services?.rustVersion || '1.101';
    const crateName = sanitizeIdentifier(project.name, 'rust_app');
    const framework = (project.rustFramework || 'std').toLowerCase();
    const port = project.appPort || 8080;

    await fs.ensureDir(path.join(project.path, 'src'));
    sendOutput(`Scaffolding Rust project "${crateName}" (${framework}) with Rust ${rustVersion}...`, 'info');

    let cargoToml = `[package]\nname = "${crateName}"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\n`;
    let mainRs = `use std::env;\nuse std::io::Write;\nuse std::net::TcpListener;\n\nfn main() {\n    let port = env::var("PORT").unwrap_or_else(|_| "${port}".to_string());\n    let addr = format!("127.0.0.1:{}", port);\n    let listener = TcpListener::bind(&addr).expect("failed to bind address");\n    println!("Listening on http://{}", addr);\n    for stream in listener.incoming().flatten() {\n        let mut stream = stream;\n        let body = "Hello from ${project.name} (Rust)";\n        let response = format!(\n            "HTTP/1.1 200 OK\\r\\nContent-Type: text/plain; charset=utf-8\\r\\nContent-Length: {}\\r\\n\\r\\n{}",\n            body.len(),\n            body\n        );\n        let _ = stream.write_all(response.as_bytes());\n    }\n}\n`;

    if (framework === 'axum') {
      cargoToml += `axum = "0.8"\ntokio = { version = "1", features = ["full"] }\n`;
      mainRs = `use axum::{routing::get, Router};\nuse std::env;\n\n#[tokio::main]\nasync fn main() {\n    let port = env::var("PORT").unwrap_or_else(|_| "${port}".to_string());\n    let app = Router::new().route("/", get(|| async { "Hello from ${project.name} (Axum)" }));\n    let addr = format!("127.0.0.1:{}", port);\n    let listener = tokio::net::TcpListener::bind(&addr).await.unwrap();\n    println!("Listening on http://{}", addr);\n    axum::serve(listener, app).await.unwrap();\n}\n`;
    } else if (framework === 'actix') {
      cargoToml += `actix-web = "4"\n`;
      mainRs = `use actix_web::{get, App, HttpResponse, HttpServer, Responder};\nuse std::env;\n\n#[get("/")]\nasync fn index() -> impl Responder {\n    HttpResponse::Ok().body("Hello from ${project.name} (Actix Web)")\n}\n\n#[actix_web::main]\nasync fn main() -> std::io::Result<()> {\n    let port: u16 = env::var("PORT").ok().and_then(|v| v.parse().ok()).unwrap_or(${port});\n    println!("Listening on http://127.0.0.1:{}", port);\n    HttpServer::new(|| App::new().service(index))\n        .bind(("127.0.0.1", port))?\n        .run()\n        .await\n}\n`;
    }

    await fs.writeFile(path.join(project.path, 'Cargo.toml'), cargoToml, 'utf8');
    await fs.writeFile(path.join(project.path, 'src', 'main.rs'), mainRs, 'utf8');
    sendOutput('Rust project scaffolded successfully!', 'success');
  },
};
