const path = require('path');
const fs = require('fs-extra');
const forge = require('node-forge');

class SslManager {
  constructor(resourcePath, configStore, managers = {}) {
    this.resourcePath = resourcePath;
    this.configStore = configStore;
    this.managers = managers;
    this.certsPath = null;
    this.caPath = null;
    this.caKey = null;
    this.caCert = null;
    this.certificateAuthorityMatchCache = new Map();

    // Readiness gate: resolves when initialize() completes (CA key/cert are loaded).
    // Callers that need the CA to be ready (e.g. createCertificate) can await waitForReady().
    this._readyPromise = new Promise((resolve) => {
      this._resolveReady = resolve;
    });
  }

  /**
   * Wait for the SSL manager to be fully initialized (CA key & cert loaded).
   * Returns immediately if already initialized. Times out after the given ms.
   */
  async waitForReady(timeoutMs = 30000) {
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`SSL manager not ready after ${timeoutMs}ms`)), timeoutMs);
    });

    try {
      await Promise.race([this._readyPromise, timeoutPromise]);
    } catch (error) {
      this.managers.log?.systemWarn('SSL waitForReady timed out', { error: error.message });
      // Don't throw — let callers proceed and handle missing CA gracefully
    }
  }

  async initialize() {
    const dataPath = this.configStore.getDataPath();
    this.certsPath = path.join(dataPath, 'ssl', 'certs');
    this.caPath = path.join(dataPath, 'ssl', 'ca');

    await fs.ensureDir(this.certsPath);
    await fs.ensureDir(this.caPath);

    // Check if CA certificate exists, create if not
    const caCertPath = path.join(this.caPath, 'rootCA.pem');
    const caKeyPath = path.join(this.caPath, 'rootCA-key.pem');
    const isNewCA = !(await fs.pathExists(caCertPath));

    if (isNewCA) {
      try {
        await this.createRootCA();

        // Fire-and-forget: trust the Root CA in the system store.
        // Don't block initialization on this — the UAC prompt on Windows
        // can take a long time or be ignored. Certificate creation only
        // requires the CA key/cert to exist, not to be trusted.
        this.promptTrustRootCA().catch((error) => {
          this.managers.log?.systemWarn('Could not automatically trust Root CA', { error: error.message });
        });

        await this.repairCertificates();
      } catch (error) {
        this.managers.log?.systemError('Failed to create Root CA certificate', { error: error.message });
      }
    } else {
      // Load existing CA
      try {
        const caKeyPem = await fs.readFile(caKeyPath, 'utf8');
        const caCertPem = await fs.readFile(caCertPath, 'utf8');
        this.caKey = forge.pki.privateKeyFromPem(caKeyPem);
        this.caCert = forge.pki.certificateFromPem(caCertPem);
        await this.repairCertificates();
      } catch (error) {
        this.managers.log?.systemError('Failed to load existing Root CA', { error: error.message });
      }
    }

    // Signal readiness — callers of waitForReady() can now proceed
    this._resolveReady();
  }

  // Prompt user to trust the Root CA certificate
  async promptTrustRootCA() {
    const caCertPath = path.join(this.caPath, 'rootCA.pem');

    try {
      if (process.platform === 'win32') {
        // Windows: Use certutil with sudo-prompt for elevation
        const sudo = require('sudo-prompt');
        const options = {
          name: 'DevBox Pro',
        };

        return new Promise((resolve) => {
          // Use certutil to add to local machine root store (requires admin)
          const command = `certutil -f -addstore "Root" "${caCertPath}"`;

          // Add a timeout so a slow/ignored UAC prompt doesn't block forever
          const timeout = setTimeout(() => {
            this.managers.log?.systemWarn('Root CA trust prompt timed out after 15s — user can trust manually from Settings');
            resolve();
          }, 15000);

          sudo.exec(command, options, (error, stdout, stderr) => {
            clearTimeout(timeout);
            // Resolve regardless of error - don't fail initialization
            resolve();
          });
        });
      } else if (process.platform === 'darwin') {
        // macOS: Add to login keychain (requires user password)
        const { spawn } = require('child_process');

        return new Promise((resolve) => {
          const proc = spawn('security', [
            'add-trusted-cert',
            '-r', 'trustRoot',
            '-k', path.join(process.env.HOME, 'Library/Keychains/login.keychain-db'),
            caCertPath
          ]);

          proc.on('close', (code) => {
            resolve();
          });

          proc.on('error', () => {
            resolve();
          });
        });
      } else {
        // Linux: Copy to system trust store and update
        const sudo = require('sudo-prompt');
        const options = { name: 'DevBox Pro' };
        const certDest = `/usr/local/share/ca-certificates/devbox-pro-ca.crt`;
        const command = `cp "${caCertPath}" "${certDest}" && update-ca-certificates`;

        return new Promise((resolve) => {
          sudo.exec(command, options, () => {
            resolve();
          });
        });
      }
    } catch (error) {
      // Could not automatically trust Root CA - user will need to do it manually
    }
  }

  async createRootCA() {
    const keyPath = path.join(this.caPath, 'rootCA-key.pem');
    const certPath = path.join(this.caPath, 'rootCA.pem');

    // Generate a 2048-bit RSA key pair
    const keys = forge.pki.rsa.generateKeyPair(2048);
    this.caKey = keys.privateKey;

    // Create the certificate
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01';

    // Valid for 10 years
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 10);

    // Set subject and issuer (same for self-signed CA)
    const attrs = [
      { name: 'commonName', value: 'DevBox Pro Root CA' },
      { name: 'countryName', value: 'US' },
      { shortName: 'ST', value: 'Local' },
      { name: 'localityName', value: 'Local' },
      { name: 'organizationName', value: 'DevBox Pro' },
      { shortName: 'OU', value: 'Development' }
    ];
    cert.setSubject(attrs);
    cert.setIssuer(attrs);

    // Set extensions for CA certificate
    cert.setExtensions([
      {
        name: 'basicConstraints',
        cA: true,
        critical: true
      },
      {
        name: 'keyUsage',
        keyCertSign: true,
        cRLSign: true,
        digitalSignature: true,
        critical: true
      },
      {
        name: 'subjectKeyIdentifier'
      }
    ]);

    // Self-sign the certificate
    cert.sign(keys.privateKey, forge.md.sha256.create());
    this.caCert = cert;

    // Convert to PEM format and save
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey);
    const certPem = forge.pki.certificateToPem(cert);

    await fs.writeFile(keyPath, keyPem);
    if (process.platform !== 'win32') {
      await fs.chmod(keyPath, 0o600).catch(() => {});
    }
    await fs.writeFile(certPath, certPem);

    return { keyPath, certPath };
  }

  getSubjectKeyIdentifierHex(cert) {
    return cert?.getExtension?.('subjectKeyIdentifier')?.subjectKeyIdentifier?.toLowerCase() || null;
  }

  getAuthorityKeyIdentifierHex(cert) {
    const extension = cert?.getExtension?.('authorityKeyIdentifier');
    if (!extension?.value || typeof extension.value !== 'string') {
      return null;
    }

    return forge.util.bytesToHex(extension.value.slice(-20)).toLowerCase();
  }

  getDistinguishedNameKey(attributes = []) {
    return attributes
      .map((attribute) => `${attribute.type || attribute.name}:${attribute.value}`)
      .join('|');
  }

  invalidateCertificateAuthorityMatch(domain = null) {
    if (domain) {
      this.certificateAuthorityMatchCache.delete(domain);
      return;
    }

    this.certificateAuthorityMatchCache.clear();
  }

  getDomainCertDir(domain) {
    if (typeof domain !== 'string' || !domain.trim() || domain.includes('..') || /[/\\\0]/.test(domain)) {
      throw new Error(`Invalid domain for SSL certificate path: ${domain}`);
    }
    const baseDir = path.resolve(this.certsPath, '..');
    const resolvedDir = path.resolve(baseDir, domain);
    if (!resolvedDir.startsWith(`${baseDir}${path.sep}`)) {
      throw new Error(`Invalid domain for SSL certificate path: ${domain}`);
    }
    return resolvedDir;
  }

  async certificateMatchesCurrentCA(domain) {
    if (!domain || !this.caCert) {
      return false;
    }

    let certPath;
    try {
      certPath = path.join(this.getDomainCertDir(domain), 'cert.pem');
    } catch {
      return false;
    }
    if (!await fs.pathExists(certPath)) {
      this.invalidateCertificateAuthorityMatch(domain);
      return false;
    }

    try {
      const certStats = await fs.stat(certPath);
      const cacheKey = `${this.getSubjectKeyIdentifierHex(this.caCert)}:${certStats.mtimeMs}`;
      const cachedResult = this.certificateAuthorityMatchCache.get(domain);
      if (cachedResult?.cacheKey === cacheKey) {
        return cachedResult.matches;
      }

      const certPem = await fs.readFile(certPath, 'utf8');
      const leafCert = forge.pki.certificateFromPem(certPem);
      const caSubjectKeyIdentifier = this.getSubjectKeyIdentifierHex(this.caCert);
      const leafAuthorityKeyIdentifier = this.getAuthorityKeyIdentifierHex(leafCert);

      if (!caSubjectKeyIdentifier || !leafAuthorityKeyIdentifier) {
        this.certificateAuthorityMatchCache.set(domain, { cacheKey, matches: false });
        return false;
      }

      const issuerMatches = this.getDistinguishedNameKey(leafCert.issuer.attributes)
        === this.getDistinguishedNameKey(this.caCert.subject.attributes);

      const matches = issuerMatches && leafAuthorityKeyIdentifier === caSubjectKeyIdentifier;
      this.certificateAuthorityMatchCache.set(domain, { cacheKey, matches });
      return matches;
    } catch (error) {
      this.invalidateCertificateAuthorityMatch(domain);
      return false;
    }
  }

  async repairCertificates() {
    const certificates = this.configStore.get('certificates', {});

    for (const [domain, certificateInfo] of Object.entries(certificates)) {
      const matchesCurrentCA = await this.certificateMatchesCurrentCA(domain);
      if (matchesCurrentCA) {
        continue;
      }

      try {
        await this.createCertificate(certificateInfo?.domains?.length ? certificateInfo.domains : [domain]);
        this.managers.log?.systemInfo(`Regenerated SSL certificate for ${domain} to match the current DevBox Root CA`);
      } catch (error) {
        this.managers.log?.systemWarn(`Failed to regenerate SSL certificate for ${domain}`, { error: error.message });
      }
    }
  }

  async createCertificate(domains) {
    if (!Array.isArray(domains) || domains.length === 0) {
      throw new Error('At least one domain is required');
    }

    if (!this.caKey || !this.caCert) {
      throw new Error('Root CA not initialized. Please restart the application.');
    }

    const primaryDomain = domains[0];

    // Create per-domain directory for certificates
    const domainCertDir = this.getDomainCertDir(primaryDomain);
    await fs.ensureDir(domainCertDir);

    const keyPath = path.join(domainCertDir, 'key.pem');
    const certPath = path.join(domainCertDir, 'cert.pem');

    // Generate key pair for the domain certificate
    const keys = forge.pki.rsa.generateKeyPair(2048);

    // Create the certificate
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = Date.now().toString(16);

    // Valid for ~2 years (825 days for browser compatibility)
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setDate(cert.validity.notBefore.getDate() + 825);

    // Set subject
    const attrs = [
      { name: 'commonName', value: primaryDomain },
      { name: 'countryName', value: 'US' },
      { shortName: 'ST', value: 'Local' },
      { name: 'localityName', value: 'Local' },
      { name: 'organizationName', value: 'DevBox Pro' },
      { shortName: 'OU', value: 'Development' }
    ];
    cert.setSubject(attrs);

    // Set issuer from CA certificate
    cert.setIssuer(this.caCert.subject.attributes);

    // Build Subject Alternative Names
    const altNames = [];
    domains.forEach((domain) => {
      altNames.push({ type: 2, value: domain }); // DNS name
      // Add wildcard for non-wildcard domains
      if (!domain.startsWith('*.')) {
        altNames.push({ type: 2, value: `*.${domain}` });
      }
    });

    // Set extensions
    cert.setExtensions([
      {
        name: 'basicConstraints',
        cA: false
      },
      {
        name: 'keyUsage',
        digitalSignature: true,
        keyEncipherment: true,
        nonRepudiation: true
      },
      {
        name: 'extKeyUsage',
        serverAuth: true,
        clientAuth: true
      },
      {
        name: 'subjectAltName',
        altNames: altNames
      },
      {
        name: 'subjectKeyIdentifier'
      },
      {
        name: 'authorityKeyIdentifier',
        keyIdentifier: forge.util.hexToBytes(this.getSubjectKeyIdentifierHex(this.caCert))
      }
    ]);

    // Sign with CA private key
    cert.sign(this.caKey, forge.md.sha256.create());

    // Convert to PEM format and save
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey);
    const certPem = forge.pki.certificateToPem(cert);

    await fs.writeFile(keyPath, keyPem);
    if (process.platform !== 'win32') {
      await fs.chmod(keyPath, 0o600).catch(() => {});
    }
    await fs.writeFile(certPath, certPem);
    this.invalidateCertificateAuthorityMatch(primaryDomain);

    // Store certificate info
    const certificates = this.configStore.get('certificates', {});
    certificates[primaryDomain] = {
      domains,
      keyPath,
      certPath,
      createdAt: new Date().toISOString(),
      expiresAt: cert.validity.notAfter.toISOString(),
    };
    this.configStore.set('certificates', certificates);

    return {
      domain: primaryDomain,
      domains,
      keyPath,
      certPath,
    };
  }

  async deleteCertificate(domain) {
    const certificates = this.configStore.get('certificates', {});
    const cert = certificates[domain];

    if (!cert) {
      throw new Error(`Certificate for ${domain} not found`);
    }

    // Delete per-domain certificate directory
    const domainCertDir = this.getDomainCertDir(domain);
    if (await fs.pathExists(domainCertDir)) {
      await fs.remove(domainCertDir);
    }
    this.invalidateCertificateAuthorityMatch(domain);

    // Remove from config
    delete certificates[domain];
    this.configStore.set('certificates', certificates);

    return { success: true };
  }

  async trustCertificate(domain) {
    const certificates = this.configStore.get('certificates', {});
    const cert = certificates[domain];

    if (!cert) {
      throw new Error(`Certificate for ${domain} not found`);
    }

    // Trust the root CA instead of individual certificates
    const caCertPath = path.join(this.caPath, 'rootCA.pem');

    try {
      if (process.platform === 'darwin') {
        // macOS: Add to System Keychain
        return new Promise((resolve) => {
          const sudo = require('sudo-prompt');
          const command = `security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${caCertPath}"`;

          sudo.exec(command, { name: 'DevBox Pro' }, (error) => {
            if (error) {
              resolve({
                success: false,
                error: error.message,
                manual: this.getTrustInstructions(),
              });
            } else {
              resolve({ success: true, message: 'Certificate trusted successfully' });
            }
          });
        });
      } else if (process.platform === 'win32') {
        // Windows: Add to certificate store with elevation
        const sudo = require('sudo-prompt');

        return new Promise((resolve) => {
          const command = `certutil -addstore -f "Root" "${caCertPath}"`;
          sudo.exec(command, { name: 'DevBox Pro' }, (error) => {
            if (error) {
              resolve({
                success: false,
                error: error.message,
                manual: this.getTrustInstructions(),
              });
            } else {
              resolve({ success: true, message: 'Certificate trusted successfully' });
            }
          });
        });
      } else {
        // Linux: Copy to system trust store and update
        const sudo = require('sudo-prompt');
        const certDest = `/usr/local/share/ca-certificates/devbox-pro-ca.crt`;
        const command = `cp "${caCertPath}" "${certDest}" && update-ca-certificates`;

        return new Promise((resolve) => {
          sudo.exec(command, { name: 'DevBox Pro' }, (error) => {
            if (error) {
              resolve({
                success: false,
                error: error.message,
                manual: this.getTrustInstructions(),
              });
            } else {
              resolve({ success: true, message: 'Certificate trusted successfully' });
            }
          });
        });
      }

      return { success: true, message: 'Certificate trusted successfully' };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        manual: this.getTrustInstructions(),
      };
    }
  }

  getTrustInstructions() {
    const caCertPath = path.join(this.caPath, 'rootCA.pem');

    if (process.platform === 'darwin') {
      return `To trust the DevBox Pro certificate manually:
1. Open Keychain Access
2. File > Import Items
3. Select: ${caCertPath}
4. Double-click the imported certificate
5. Expand "Trust" and set "When using this certificate" to "Always Trust"`;
    } else if (process.platform === 'win32') {
      return `To trust the DevBox Pro certificate manually:
1. Double-click: ${caCertPath}
2. Click "Install Certificate"
3. Select "Current User" or "Local Machine"
4. Choose "Place all certificates in the following store"
5. Browse and select "Trusted Root Certification Authorities"
6. Click "Finish"`;
    } else {
      return `To trust the DevBox Pro certificate manually (Linux):
1. Copy the certificate to the system trust store:
   sudo cp "${caCertPath}" /usr/local/share/ca-certificates/devbox-pro-ca.crt
2. Update the CA store:
   sudo update-ca-certificates
3. For Firefox, you may need to import it manually via Settings > Privacy & Security > Certificates > Import`;
    }
  }

  listCertificates() {
    return this.configStore.get('certificates', {});
  }

  getCertificate(domain) {
    const certificates = this.configStore.get('certificates', {});
    return certificates[domain] || null;
  }

  getCertificatePaths(domain) {
    const cert = this.getCertificate(domain);
    if (!cert) return null;

    return {
      key: cert.keyPath,
      cert: cert.certPath,
    };
  }

  // Get SSL status for UI
  getStatus() {
    return {
      initialized: !!(this.caKey && this.caCert),
      certsPath: this.certsPath,
      caPath: this.caPath,
    };
  }

  // Check if SSL is available
  isAvailable() {
    return !!(this.caKey && this.caCert);
  }
}

module.exports = { SslManager };
