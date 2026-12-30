import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useModal } from '../context/ModalContext';
import InstallationProgress from '../components/InstallationProgress';
import ImportProjectModal from '../components/ImportProjectModal';
import { normalizeInstallationOutput } from '../utils/terminalOutput';
import { formatPhpRuntimeLabel } from '../utils/phpRuntime';
import {
  ArrowLeft,
  ArrowRight,
  Folder,
  FolderOpen,
  Check,
  Database,
  Globe,
  Settings,
  Zap,
  AlertTriangle,
  Download,
  Server,
  Layers,
  Code,
  GitBranch,
  Key,
  Copy,
  Lock,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
} from 'lucide-react';
import clsx from 'clsx';

// Framework icons as SVG components
const LaravelIcon = ({ className }) => (
  <svg viewBox="0 0 50 52" className={className} fill="currentColor">
    <path d="M49.626 11.564a.809.809 0 0 1 .028.209v10.972a.8.8 0 0 1-.402.694l-9.209 5.302V39.25c0 .286-.152.55-.4.694L20.42 51.01c-.044.025-.092.041-.14.058-.018.006-.035.017-.054.022a.805.805 0 0 1-.41 0c-.022-.006-.042-.018-.063-.026-.044-.016-.09-.03-.132-.054L.402 39.944A.801.801 0 0 1 0 39.25V6.334c0-.072.01-.142.028-.21.006-.023.02-.044.028-.067.015-.042.029-.085.051-.124.015-.026.037-.047.055-.071.023-.032.044-.065.071-.093.023-.023.053-.04.079-.06.029-.024.055-.05.088-.069h.001l9.61-5.533a.802.802 0 0 1 .8 0l9.61 5.533h.002c.032.02.059.045.088.068.026.02.055.038.078.06.028.029.048.062.072.094.017.024.04.045.054.071.023.04.036.082.052.124.008.023.022.044.028.068a.809.809 0 0 1 .028.209v20.559l8.008-4.611v-10.51c0-.07.01-.141.028-.208.007-.024.02-.045.028-.068.016-.042.03-.085.052-.124.015-.026.037-.047.054-.071.024-.032.044-.065.072-.093.023-.023.052-.04.078-.06.03-.024.056-.05.088-.069h.001l9.611-5.533a.801.801 0 0 1 .8 0l9.61 5.533c.034.02.06.045.09.068.025.02.054.038.077.06.028.029.048.062.072.094.018.024.04.045.054.071.023.039.036.082.052.124.009.023.022.044.028.068zm-1.574 10.718v-9.124l-3.363 1.936-4.646 2.675v9.124l8.01-4.611zm-9.61 16.505v-9.13l-4.57 2.61-13.05 7.448v9.216l17.62-10.144zM1.602 7.719v31.068L19.22 48.93v-9.214l-9.204-5.209-.003-.002-.004-.002c-.031-.018-.057-.044-.086-.066-.025-.02-.054-.036-.076-.058l-.002-.003c-.026-.025-.044-.056-.066-.084-.02-.027-.044-.05-.06-.078l-.001-.003c-.018-.03-.029-.066-.042-.1-.013-.03-.03-.058-.038-.09v-.001c-.01-.038-.012-.078-.016-.117-.004-.03-.012-.06-.012-.09v-.002-21.481L4.965 9.654 1.602 7.72zm8.81-5.994L2.405 6.334l8.005 4.609 8.006-4.61-8.006-4.608zm4.164 28.764l4.645-2.674V7.719l-3.363 1.936-4.646 2.675v20.096l3.364-1.937zM39.243 7.164l-8.006 4.609 8.006 4.609 8.005-4.61-8.005-4.608zm-.801 10.605l-4.646-2.675-3.363-1.936v9.124l4.645 2.674 3.364 1.937v-9.124zM20.02 38.33l11.743-6.704 5.87-3.35-8-4.606-9.211 5.303-8.395 4.833 7.993 4.524z" />
  </svg>
);

const SymfonyIcon = ({ className }) => (
  <svg viewBox="0 0 512 512" className={className} fill="currentColor">
    <path d="M256 8C119 8 8 119 8 256s111 248 248 248 248-111 248-248S393 8 256 8zm133.74 143.54c-11.47.41-19.4-6.45-19.77-16.87-.27-9.18 6.68-13.44 6.53-18.85-.23-6.55-10.16-6.82-12.87-6.67-39.78 1.29-48.59 57-58.89 113.85 21.43 3.15 36.65-.72 45.14-6.22 12-7.75-3.34-15.72-1.42-24.56 4-18.16 32.55-19 32 5.3-.36 17.86-25.92 41.81-77.6 35.7-10.76 59.52-18.35 115-58.2 161.72-29 34.46-58.4 39.82-71.58 40.26-24.65.85-41-12.31-41.58-29.84-.56-17 14.45-26.26 24.31-26.59 21.89-.75 30.12 25.67 14.88 34-12.09 9.71.11 12.61 2.05 12.55 10.42-.36 17.34-5.51 22.18-9 24-17.56 43.1-71.07 51.58-107.34-32.48-4.94-43.32-31.5-43.1-53.86.17-17.88 9.77-57.39 93.88-57.39 14.27 0 25.59 1.64 34.51 4.06 9.61-59.95 19-82.3 63.24-82.8 21.73-.25 33.67 9.52 33.83 25.06.33 31.55-50.83 34.9-50.24.03z" />
  </svg>
);

const WordPressIcon = ({ className }) => (
  <svg viewBox="0 0 512 512" className={className} fill="currentColor">
    <path d="M61.7 169.4l101.5 278C92.2 413 43.3 340.2 43.3 256c0-30.9 6.6-60.1 18.4-86.6zm337.9 75.9c0-26.3-9.4-44.5-17.5-58.7-10.8-17.5-20.9-32.4-20.9-49.9 0-19.6 14.8-37.8 35.7-37.8.9 0 1.8.1 2.8.2-37.9-34.7-88.3-55.9-143.7-55.9-74.3 0-139.7 38.1-177.8 95.9 5 .2 9.7.3 13.7.3 22.2 0 56.7-2.7 56.7-2.7 11.5-.7 12.8 16.2 1.4 17.5 0 0-11.5 1.3-24.3 2l77.5 230.4L249.8 247l-33.1-90.8c-11.5-.7-22.3-2-22.3-2-11.5-.7-10.1-18.2 1.3-17.5 0 0 35.1 2.7 56 2.7 22.2 0 56.7-2.7 56.7-2.7 11.5-.7 12.8 16.2 1.4 17.5 0 0-11.5 1.3-24.3 2l76.9 228.7 21.2-70.9c9-29.4 16-50.5 16-68.7zm-139.9 29.3l-63.8 185.5c19.1 5.6 39.2 8.7 60.1 8.7 24.8 0 48.5-4.3 70.6-12.1-.6-.9-1.1-1.9-1.5-2.9l-65.4-179.2zm183-120.7c.9 6.8 1.4 14 1.4 21.9 0 21.6-4 45.8-16.2 76.2l-65 187.9C426.2 403 468.7 334.5 468.7 256c0-37-9.4-71.8-26-102.1zM504 256c0 136.8-111.3 248-248 248C119.2 504 8 392.7 8 256 8 119.2 119.2 8 256 8c136.7 0 248 111.2 248 248zm-11.4 0c0-130.5-106.2-236.6-236.6-236.6C125.5 19.4 19.4 125.5 19.4 256S125.6 492.6 256 492.6c130.5 0 236.6-106.1 236.6-236.6z" />
  </svg>
);

const PhpIcon = ({ className }) => (
  <svg viewBox="0 0 640 512" className={className} fill="currentColor">
    <path d="M320 104.5c171.4 0 303.2 72.2 303.2 151.5S491.3 407.5 320 407.5c-171.4 0-303.2-72.2-303.2-151.5S148.7 104.5 320 104.5m0-16.8C143.3 87.7 0 163 0 256s143.3 168.3 320 168.3S640 349 640 256 496.7 87.7 320 87.7zM218.2 242.5c-7.9 40.5-35.8 36.3-70.1 36.3l13.7-70.6c38 0 63.8-4.1 56.4 34.3zM97.4 350.3h36.7l8.7-44.8c41.1 0 66.6 3 90.2-19.1 26.1-24 32.9-66.7 14.3-88.1-9.7-11.2-25.3-16.7-46.5-16.7h-70.7L97.4 350.3zm185.7-213.6h36.5l-8.7 44.8c31.5 0 60.7-2.3 74.8 10.7 14.8 13.6 7.7 31-8.3 113.1h-37c15.4-79.4 18.3-86 12.7-92-5.4-5.8-17.7-4.6-47.4-4.6l-18.8 96.6h-36.5l32.7-168.6zM505 242.5c-8 41.1-36.7 36.3-70.1 36.3l13.7-70.6c38.2 0 63.8-4.1 56.4 34.3zM384.2 350.3H421l8.7-44.8c43.2 0 67.1 2.5 90.2-19.1 26.1-24 32.9-66.7 14.3-88.1-9.7-11.2-25.3-16.7-46.5-16.7H417l-32.8 168.7z" />
  </svg>
);

const NodeJsIcon = ({ className }) => (
  <svg viewBox="0 0 448 512" className={className} fill="currentColor">
    <path d="M224 508c-6.7 0-13.5-1.8-19.4-5.2l-61.7-36.5c-9.2-5.2-4.7-7-1.7-8 12.3-4.3 14.8-5.2 27.9-12.7 1.4-.8 3.2-.5 4.6.4l47.4 28.1c1.7 1 4.1 1 5.7 0l184.7-106.6c1.7-1 2.8-3 2.8-5V149.3c0-2.1-1.1-4-2.9-5.1L226.8 37.7c-1.7-1-4-1-5.7 0L36.6 144.3c-1.8 1-2.9 3-2.9 5.1v213.1c0 2 1.1 4 2.9 4.9l50.6 29.2c27.5 13.7 44.3-2.4 44.3-18.7V167.5c0-3 2.4-5.3 5.4-5.3h23.4c2.9 0 5.4 2.3 5.4 5.3V378c0 36.6-20 57.6-54.7 57.6-10.7 0-19.1 0-42.5-11.6l-48.4-27.9C8.1 389.2.7 376.3.7 362.4V149.3c0-13.8 7.4-26.8 19.4-33.7L204.6 8.9c11.7-6.6 27.2-6.6 38.8 0l184.7 106.7c12 6.9 19.4 19.8 19.4 33.7v213.1c0 13.8-7.4 26.7-19.4 33.7L243.4 502.8c-5.9 3.4-12.6 5.2-19.4 5.2zm149.1-210.1c0-39.9-27-50.5-83.7-58-57.4-7.6-63.2-11.5-63.2-24.9 0-11.1 4.9-25.9 47.4-25.9 37.9 0 51.9 8.2 57.7 33.8.5 2.4 2.7 4.2 5.2 4.2h24c1.5 0 2.9-.6 3.9-1.7s1.5-2.6 1.4-4.1c-3.7-44.1-33-64.6-92.2-64.6-52.7 0-84.1 22.2-84.1 59.5 0 40.4 31.3 51.6 81.8 56.6 60.5 5.9 65.2 14.8 65.2 26.7 0 20.6-16.6 29.4-55.5 29.4-48.9 0-59.6-12.3-63.2-36.6-.4-2.6-2.6-4.5-5.3-4.5h-23.9c-3 0-5.3 2.4-5.3 5.3 0 31.1 16.9 68.2 97.8 68.2 58.4-.1 92-23.2 92-63.4z" />
  </svg>
);

const PythonIcon = ({ className }) => (
  <span className={clsx(className, 'inline-flex items-center justify-center font-bold text-base leading-none')}>🐍</span>
);

const GoIcon = ({ className }) => (
  <span className={clsx(className, 'inline-flex items-center justify-center font-extrabold text-sm leading-none tracking-tight')}>Go</span>
);

const RustIcon = ({ className }) => (
  <span className={clsx(className, 'inline-flex items-center justify-center font-bold text-base leading-none')}>🦀</span>
);

const PROXY_PROJECT_TYPES = ['nodejs', 'python', 'go', 'rust'];

const PROJECT_TYPES = [
  {
    id: 'laravel',
    name: 'Laravel',
    description: 'Full-stack PHP framework with Eloquent ORM',
    icon: LaravelIcon,
    iconColor: 'text-red-500',
    features: ['Artisan CLI', 'Queue Workers', 'Scheduler'],
  },
  {
    id: 'symfony',
    name: 'Symfony',
    description: 'Professional PHP framework for web applications',
    icon: SymfonyIcon,
    iconColor: 'text-yellow-500',
    features: ['Console Commands', 'Doctrine ORM'],
  },
  {
    id: 'wordpress',
    name: 'WordPress',
    description: 'Popular CMS for websites and blogs',
    icon: WordPressIcon,
    iconColor: 'text-blue-500',
    features: ['WP-CLI Support', 'Multisite Ready'],
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    description: 'Pure Node.js application (Express, Next.js, etc.)',
    icon: NodeJsIcon,
    iconColor: 'text-green-500',
    features: ['Express', 'Next.js', 'Fastify'],
  },
  {
    id: 'python',
    name: 'Python',
    description: 'Python web application (Django, FastAPI, Flask)',
    icon: PythonIcon,
    iconColor: 'text-amber-500',
    features: ['Django', 'FastAPI', 'Flask'],
  },
  {
    id: 'go',
    name: 'Go',
    description: 'Compiled Go backend & HTTP services',
    icon: GoIcon,
    iconColor: 'text-cyan-600',
    features: ['net/http', 'Gin', 'Fiber', 'Echo'],
  },
  {
    id: 'rust',
    name: 'Rust',
    description: 'Memory-safe Rust web servers with Cargo',
    icon: RustIcon,
    iconColor: 'text-orange-600',
    features: ['Axum', 'Actix Web', 'Cargo'],
  },
  {
    id: 'custom',
    name: 'Custom PHP',
    description: 'Any PHP application or framework',
    icon: PhpIcon,
    iconColor: 'text-indigo-500',
    features: ['Flexible Configuration'],
  },
];

const WIZARD_STEPS = [
  { id: 'type', title: 'Project Type', icon: Folder },
  { id: 'details', title: 'Details', icon: Settings },
  { id: 'services', title: 'Services', icon: Database },
  { id: 'domain', title: 'Domain & Server', icon: Globe },
  { id: 'review', title: 'Review', icon: Check },
];

function CreateProject() {
  const navigate = useNavigate();
  const { projects, settings, refreshProjects, createProject } = useApp();
  const { showAlert } = useModal();
  const [currentStep, setCurrentStep] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [showInstallProgress, setShowInstallProgress] = useState(false);
  const [installOutput, setInstallOutput] = useState([]);
  const [installComplete, setInstallComplete] = useState(false);
  const [installError, setInstallError] = useState(false);
  const [createdProject, setCreatedProject] = useState(null);
  const [defaultProjectsPath, setDefaultProjectsPath] = useState('');
  const [pathManuallySet, setPathManuallySet] = useState(false);
  const [serviceConfig, setServiceConfig] = useState({
    versions: { php: [], mysql: [], mariadb: [], redis: [], nginx: [], apache: [], nodejs: [], postgresql: [], mongodb: [], python: [], go: [], rust: [], memcached: [] },
    portOffsets: {},
    defaultPorts: {},
  });
  const [binariesStatus, setBinariesStatus] = useState({
    loading: true,
    php: [],
    nginx: false,
    apache: false,
    mysql: false,
    mariadb: false,
    redis: false,
    nodejs: [],
    postgresql: [],
    mongodb: [],
    python: [],
    go: [],
    rust: [],
    memcached: [],
    minio: false,
    git: false, // Track Git availability
  });
  const [gitStatus, setGitStatus] = useState({ available: false, source: null, checking: true });
  const [formData, setFormData] = useState({
    name: '',
    path: '',
    type: 'laravel',
    phpVersion: '8.4',
    installFresh: true, // Install fresh Laravel/WordPress
    services: {
      mysql: true,
      mysqlVersion: '8.4',
      mariadb: false,
      mariadbVersion: '11.4',
      redis: false,
      redisVersion: '7.4',
      nodejs: false,
      nodejsVersion: '20',
      queue: false,
      postgresql: false,
      postgresqlVersion: '17',
      mongodb: false,
      mongodbVersion: '8.0',
      python: false,
      pythonVersion: '3.13',
      go: false,
      goVersion: '1.27',
      rust: false,
      rustVersion: '1.101',
      memcached: false,
      memcachedVersion: '1.6',
      minio: false,
    },
    appPort: 8000,
    pythonFramework: 'django',
    pythonStartCommand: 'python manage.py runserver 127.0.0.1:8000',
    goFramework: 'nethttp',
    goStartCommand: 'go run .',
    rustFramework: 'std',
    rustStartCommand: 'cargo run',
    domain: '',
    ssl: true,
    webServer: 'nginx', // 'nginx' or 'apache'
    webServerVersion: '1.28',
    // Git clone options
    projectSource: 'new', // 'new' or 'clone'
    repositoryUrl: '',
    authType: 'public', // 'public', 'token', 'ssh'
    accessToken: '',
    documentRoot: '', // Custom document root (relative to project path or absolute)
    wordpressVersion: 'latest', // WordPress version selection
    // Node.js project options
    nodeFramework: '',
    nodePort: 3000,
    nodeStartCommand: 'npm start',
    deploymentMode: 'global',
  });
  const [compatibilityWarnings, setCompatibilityWarnings] = useState([]);
  const [sshKeyInfo, setSshKeyInfo] = useState({ exists: false, publicKey: '' });
  const [testingAuth, setTestingAuth] = useState(false);
  const [authTestResult, setAuthTestResult] = useState(null);
  const [generatingSshKey, setGeneratingSshKey] = useState(false);
  const [sshKeyError, setSshKeyError] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importProjectData, setImportProjectData] = useState(null);

  // Handle import project selection
  const handleImportProject = (projectInfo) => {
    setImportProjectData(projectInfo);
    setShowImportModal(true);
  };

  // Load default projects path from settings
  useEffect(() => {
    const loadDefaultPath = async () => {
      try {
        const allSettings = await window.devbox?.settings?.getAll?.();
        const defaultPath = allSettings?.settings?.defaultProjectsPath;
        if (defaultPath) {
          setDefaultProjectsPath(defaultPath);
        }
      } catch (error) {
        // Error loading settings
      }
    };
    loadDefaultPath();
  }, []);

  // Load service configuration
  useEffect(() => {
    const loadServiceConfig = async () => {
      try {
        const config = await window.devbox?.binaries.getServiceConfig();
        if (config) {
          setServiceConfig(config);
        }
      } catch (error) {
        // Error loading service config
      }
    };
    loadServiceConfig();
  }, []);

  // Auto-generate path when name changes (if path wasn't manually set)
  useEffect(() => {
    if (formData.name && defaultProjectsPath && !pathManuallySet) {
      // Generate path from name: remove special chars, lowercase, replace spaces with dashes
      const safeFolderName = formData.name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-');

      // Use platform-appropriate separator
      const separator = navigator.platform.toLowerCase().includes('win') ? '\\' : '/';
      const generatedPath = `${defaultProjectsPath}${separator}${safeFolderName}`;

      setFormData(prev => ({ ...prev, path: generatedPath }));
    }
  }, [formData.name, defaultProjectsPath, pathManuallySet]);

  // Listen for terminal output during installation - always active
  useEffect(() => {
    const handleOutput = (data) => {
      // Add null check for data since different terminal events have different structures
      if (!data || !data.projectId) return;
      if (data.projectId === 'installation') {
        // Check for completion signal
        if (data.type === 'complete') {
          setInstallComplete(true);
          return;
        }

        // Don't add empty text
        if (!data.text) return;

        const normalizedLines = normalizeInstallationOutput(data.text);
        if (normalizedLines.length === 0) return;

        // Check for error in type
        if (data.type === 'error') {
          setInstallError(true);
        }

        setInstallOutput((prev) => {
          const next = [...prev];

          for (const text of normalizedLines) {
            const lastLine = next[next.length - 1];
            if (lastLine?.text === text && lastLine?.type === data.type) {
              continue;
            }

            next.push({ text, type: data.type });
          }

          return next;
        });
      }
    };

    // Handle installation complete event - auto redirect to project overview
    const handleInstallComplete = async (event, data) => {
      if (data?.projectId) {
        // Refresh projects to get updated running status
        await refreshProjects();
        // Small delay to let user see the success message
        setTimeout(() => {
          setShowInstallProgress(false);
          navigate(`/projects/${data.projectId}`);
        }, 2000);
      }
    };

    // Subscribe to terminal output immediately
    const cleanupOutput = window.devbox?.terminal?.onOutput?.(handleOutput);
    const cleanupComplete = window.devbox?.terminal?.onInstallComplete?.(handleInstallComplete);

    return () => {
      if (cleanupOutput && typeof cleanupOutput === 'function') {
        cleanupOutput();
      }
      if (cleanupComplete && typeof cleanupComplete === 'function') {
        cleanupComplete();
      }
    };
  }, [navigate, refreshProjects]); // Add navigate and refreshProjects dependency

  // Check available binaries on mount
  useEffect(() => {
    const checkBinaries = async () => {
      try {
        const status = await window.devbox?.binaries.getStatus();
        if (status) {
          // PHP versions
          const phpVersions = Object.entries(status.php || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // MySQL versions
          const mysqlVersions = Object.entries(status.mysql || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // MariaDB versions
          const mariadbVersions = Object.entries(status.mariadb || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Redis versions
          const redisVersions = Object.entries(status.redis || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Node.js versions
          const nodejsVersions = Object.entries(status.nodejs || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // PostgreSQL versions
          const postgresqlVersions = Object.entries(status.postgresql || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // MongoDB versions
          const mongodbVersions = Object.entries(status.mongodb || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Python versions
          const pythonVersions = Object.entries(status.python || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Go versions
          const goVersions = Object.entries(status.go || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Rust versions
          const rustVersions = Object.entries(status.rust || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // Memcached versions
          const memcachedVersions = Object.entries(status.memcached || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version);

          // MinIO (single version)
          const minioInstalled = status.minio?.installed === true;

          // Nginx versions - sorted descending (latest first)
          const nginxVersions = Object.entries(status.nginx || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version)
            .sort((a, b) => parseFloat(b) - parseFloat(a));

          // Apache versions - sorted descending (latest first)
          const apacheVersions = Object.entries(status.apache || {})
            .filter(([_, info]) => info.installed)
            .map(([version]) => version)
            .sort((a, b) => parseFloat(b) - parseFloat(a));

          setBinariesStatus({
            loading: false,
            php: phpVersions,
            mysql: mysqlVersions,
            mariadb: mariadbVersions,
            redis: redisVersions,
            nodejs: nodejsVersions,
            nginx: nginxVersions,
            apache: apacheVersions,
            git: status.git || false,
            postgresql: postgresqlVersions,
            mongodb: mongodbVersions,
            python: pythonVersions,
            go: goVersions,
            rust: rustVersions,
            memcached: memcachedVersions,
            minio: minioInstalled,
          });

          // Set default versions to first available
          const updates = {};
          if (phpVersions.length > 0 && !phpVersions.includes(formData.phpVersion)) {
            updates.phpVersion = phpVersions[0];
          }
          if (mysqlVersions.length > 0 && !mysqlVersions.includes(formData.services.mysqlVersion)) {
            updates.services = { ...formData.services, mysqlVersion: mysqlVersions[0] };
          }
          if (nodejsVersions.length > 0 && !nodejsVersions.includes(formData.services.nodejsVersion)) {
            updates.services = { ...(updates.services || formData.services), nodejsVersion: nodejsVersions[0] };
          }
          if (pythonVersions.length > 0 && !pythonVersions.includes(formData.services.pythonVersion)) {
            updates.services = { ...(updates.services || formData.services), pythonVersion: pythonVersions[0] };
          }
          if (goVersions.length > 0 && !goVersions.includes(formData.services.goVersion)) {
            updates.services = { ...(updates.services || formData.services), goVersion: goVersions[0] };
          }
          if (rustVersions.length > 0 && !rustVersions.includes(formData.services.rustVersion)) {
            updates.services = { ...(updates.services || formData.services), rustVersion: rustVersions[0] };
          }
          if (nginxVersions.length > 0 && !nginxVersions.includes(formData.webServerVersion) && formData.webServer === 'nginx') {
            updates.webServerVersion = nginxVersions[0];
          } else if (nginxVersions.length === 0 && apacheVersions.length > 0 && formData.webServer === 'nginx') {
            updates.webServer = 'apache';
            updates.webServerVersion = apacheVersions[0];
          } else if (nginxVersions.length === 0 && apacheVersions.length === 0 && (nodejsVersions.length > 0 || pythonVersions.length > 0 || goVersions.length > 0 || rustVersions.length > 0)) {
            updates.webServer = 'none';
            updates.ssl = false;
          }
          if (phpVersions.length === 0) {
            if (pythonVersions.length > 0) {
              updates.type = 'python';
            } else if (goVersions.length > 0) {
              updates.type = 'go';
            } else if (rustVersions.length > 0) {
              updates.type = 'rust';
            } else if (nodejsVersions.length > 0) {
              updates.type = 'nodejs';
            }
          }
          if (Object.keys(updates).length > 0) {
            updateFormData(updates);
          }
        } else {
          setBinariesStatus(prev => ({ ...prev, loading: false }));
        }
      } catch (error) {
        // Error checking binaries
        setBinariesStatus(prev => ({ ...prev, loading: false }));
      }
    };
    checkBinaries();
  }, []);

  // Check Git availability (system or portable)
  useEffect(() => {
    const checkGit = async () => {
      try {
        const result = await window.devbox?.git?.isAvailable();
        setGitStatus({
          available: result?.available || false,
          source: result?.source || null,
          version: result?.version || null,
          checking: false,
        });

        // Also check for existing SSH key
        if (result?.available) {
          const sshResult = await window.devbox?.git?.getSshPublicKey();
          if (sshResult?.exists) {
            setSshKeyInfo({ exists: true, publicKey: sshResult.publicKey });
          }
        }
      } catch (error) {
        setGitStatus({ available: false, source: null, checking: false });
      }
    };
    checkGit();
  }, []);

  // Check compatibility when form changes
  useEffect(() => {
    const checkCompat = async () => {
      try {
        const config = {
          type: formData.type,
          installFresh: formData.installFresh,
          phpVersion: formData.phpVersion,
          mysqlVersion: formData.services.mysql ? formData.services.mysqlVersion : null,
          mariadbVersion: formData.services.mariadb ? formData.services.mariadbVersion : null,
          redisVersion: formData.services.redis ? formData.services.redisVersion : null,
          nodejsVersion: formData.type === 'nodejs' || formData.services.nodejs ? formData.services.nodejsVersion : null,
          webServer: formData.webServer,
          webServerVersion: formData.webServerVersion,
        };
        const result = await window.devbox?.projects.checkCompatibility(config);
        if (result?.warnings) {
          setCompatibilityWarnings(result.warnings);
        } else {
          setCompatibilityWarnings([]);
        }
      } catch (error) {
        // Error checking compatibility
      }
    };
    checkCompat();
  }, [formData.phpVersion, formData.services, formData.type, formData.installFresh, formData.wordpressVersion, formData.webServer, formData.webServerVersion]);

  // Check if required binaries are available
  const hasRequiredBinaries = () => {
    const hasWebServer = (binariesStatus.nginx?.length > 0) || (binariesStatus.apache?.length > 0);
    const hasAnyProxyRuntime = (binariesStatus.nodejs?.length > 0)
      || (binariesStatus.python?.length > 0)
      || (binariesStatus.go?.length > 0)
      || (binariesStatus.rust?.length > 0);

    // On Step 0 (Project Type), allow the wizard to render if PHP+webServer OR any standalone runtime is installed
    if (currentStep === 0) {
      return ((binariesStatus.php?.length > 0) && hasWebServer) || hasAnyProxyRuntime;
    }

    // Proxy/standalone runtimes can run directly on localhost:<port> even without Nginx/Apache
    if (formData.type === 'nodejs') {
      return binariesStatus.nodejs?.length > 0;
    }
    if (formData.type === 'python') {
      return binariesStatus.python?.length > 0;
    }
    if (formData.type === 'go') {
      return binariesStatus.go?.length > 0;
    }
    if (formData.type === 'rust') {
      return binariesStatus.rust?.length > 0;
    }
    return (binariesStatus.php?.length > 0) && hasWebServer;
  };

  const updateFormData = (updates) => {
    setFormData((prev) => ({ ...prev, ...updates }));
  };

  const handleSelectPath = async () => {
    const path = await window.devbox?.system.selectDirectory();
    if (path) {
      setPathManuallySet(true); // Mark path as manually set
      updateFormData({ path });

      // Auto-generate name from folder name if not set
      if (!formData.name) {
        const folderName = path.split(/[\\/]/).pop();
        updateFormData({
          name: folderName.charAt(0).toUpperCase() + folderName.slice(1),
          path
        });
      }
    }
  };

  const canProceed = () => {
    const isCloneFlow = formData.projectSource === 'clone';
    const hasCloneConfig = !isCloneFlow || (gitStatus?.available && !!formData.repositoryUrl.trim());

    switch (currentStep) {
      case 0:
        return !!formData.type;
      case 1:
        if (formData.type === 'nodejs') {
          return !!formData.name && !!formData.path && (binariesStatus.nodejs?.length > 0) && hasCloneConfig;
        }
        if (formData.type === 'python') {
          return !!formData.name && !!formData.path && (binariesStatus.python?.length > 0) && hasCloneConfig;
        }
        if (formData.type === 'go') {
          return !!formData.name && !!formData.path && (binariesStatus.go?.length > 0) && hasCloneConfig;
        }
        if (formData.type === 'rust') {
          return !!formData.name && !!formData.path && (binariesStatus.rust?.length > 0) && hasCloneConfig;
        }
        // Require name, path, and at least one PHP version installed
        return !!formData.name && !!formData.path && (binariesStatus.php?.length > 0) && hasCloneConfig;
      case 2:
        return true;
      case 3:
        if (PROXY_PROJECT_TYPES.includes(formData.type) && formData.webServer === 'none') {
          return true;
        }
        // Require at least one web server installed
        return (binariesStatus.nginx && binariesStatus.nginx.length > 0) ||
          (binariesStatus.apache && binariesStatus.apache.length > 0);
      case 4:
        return true;
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (currentStep < WIZARD_STEPS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleCreate = async () => {
    // Guard: path must be set before we hit the backend
    if (!formData.path || !formData.path.trim()) {
      setInstallOutput([{ text: 'Error: Project path is required. Please go back to the Details step and set a project path.', type: 'error' }]);
      setShowInstallProgress(true);
      setInstallComplete(true);
      setInstallError(true);
      return;
    }

    if (formData.projectSource === 'clone' && !formData.repositoryUrl.trim()) {
      setInstallOutput([{ text: 'Error: Repository URL is required when cloning a project.', type: 'error' }]);
      setShowInstallProgress(true);
      setInstallComplete(true);
      setInstallError(true);
      return;
    }

    setIsCreating(true);

    // Reset and show installation progress if installing fresh OR cloning from repository OR runtime project
    const shouldShowProgress =
      (formData.installFresh && (formData.type === 'laravel' || formData.type === 'wordpress' || formData.type === 'symfony' || formData.type === 'python' || formData.type === 'go' || formData.type === 'rust')) ||
      (formData.projectSource === 'clone' && formData.repositoryUrl) ||
      formData.type === 'nodejs';

    if (shouldShowProgress) {
      setInstallOutput([]); // Clear previous output
      setInstallComplete(false);
      setInstallError(false);
      setShowInstallProgress(true);
    }

    try {
      const project = await createProject({
        ...formData,
        domains: formData.domain ? [formData.domain] : undefined,
        // Ensure clone config is explicitly passed
        projectSource: formData.projectSource,
        repositoryUrl: formData.repositoryUrl,
        authType: formData.authType,
        accessToken: formData.accessToken,
      });

      if (project) {
        setCreatedProject(project);

        if (!shouldShowProgress) {
          // No installation needed, navigate directly
          navigate(`/projects/${project.id}`);
        }
        // If shouldShowProgress is true, we wait for the 'complete' signal from IPC
        // The installation is running in the background
      }
    } catch (error) {
      // Error creating project
      if (shouldShowProgress) {
        setInstallOutput((prev) => [...prev, { text: `Error: ${error.message}`, type: 'error' }]);
        setInstallComplete(true);
        setInstallError(true);
      } else {
        // Note: Can't use useModal here since this is in the parent component
        // For now we show the error in the install progress modal
        setInstallOutput((prev) => [...prev, { text: `Error: ${error.message}`, type: 'error' }]);
        setShowInstallProgress(true);
        setInstallComplete(true);
        setInstallError(true);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleInstallClose = () => {
    setShowInstallProgress(false);
    if (createdProject && !installError) {
      // Navigate to terminal tab of the new project
      navigate(`/projects/${createdProject.id}?tab=terminal`);
    }
  };

  const handleFixManually = () => {
    setShowInstallProgress(false);
    if (createdProject) {
      // Navigate to the project so user can fix it manually
      navigate(`/projects/${createdProject.id}?tab=terminal`);
    }
  };

  const handleRetryInstall = async () => {
    if (!createdProject) {
      await handleSubmit();
      return;
    }

    setInstallOutput([]);
    setInstallComplete(false);
    setInstallError(false);

    try {
      await window.devbox.projects.retryInstall(createdProject.id);
    } catch (error) {
      setInstallOutput((prev) => [...prev, { text: `Error: ${error.message}`, type: 'error' }]);
      setInstallComplete(true);
      setInstallError(true);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      {/* Installation Progress Modal */}
      <InstallationProgress
        isVisible={showInstallProgress}
        output={installOutput}
        isComplete={installComplete}
        hasError={installError}
        projectName={formData.name}
        projectType={formData.type}
        onClose={handleInstallClose}
        onFixManually={createdProject ? handleFixManually : null}
        onRetry={createdProject ? handleRetryInstall : null}
      />

      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => navigate('/projects')}
          className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Projects
        </button>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Create New Project
        </h1>
      </div>

      {/* Loading state */}
      {binariesStatus.loading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
          <span className="ml-3 text-gray-600 dark:text-gray-400">Checking available binaries...</span>
        </div>
      )}

      {/* Missing binaries warning */}
      {!binariesStatus.loading && !hasRequiredBinaries() && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-6 mb-8">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              <AlertTriangle className="w-8 h-8 text-yellow-500" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-yellow-800 dark:text-yellow-200 mb-2">
                Required Binaries Not Installed
              </h3>
              <p className="text-yellow-700 dark:text-yellow-300 mb-4">
                Before creating a project, you need to download the required binaries. Please install the following:
              </p>
              <ul className="list-disc list-inside text-yellow-700 dark:text-yellow-300 mb-4 space-y-1">
                {formData.type === 'nodejs' ? (
                  <>
                    {binariesStatus.nodejs.length === 0 && (
                      <li><strong>Node.js</strong> — At least one Node.js version is required</li>
                    )}
                    {binariesStatus.nginx.length === 0 && binariesStatus.apache.length === 0 && (
                      <li><strong>Web Server</strong> — Nginx or Apache is required to proxy requests</li>
                    )}
                  </>
                ) : formData.type === 'python' ? (
                  <>
                    {(binariesStatus.python || []).length === 0 && (
                      <li><strong>Python</strong> — At least one Python version is required</li>
                    )}
                    {binariesStatus.nginx.length === 0 && binariesStatus.apache.length === 0 && (
                      <li><strong>Web Server</strong> — Nginx or Apache is required to proxy requests</li>
                    )}
                  </>
                ) : formData.type === 'go' ? (
                  <>
                    {(binariesStatus.go || []).length === 0 && (
                      <li><strong>Go</strong> — At least one Go version is required</li>
                    )}
                    {binariesStatus.nginx.length === 0 && binariesStatus.apache.length === 0 && (
                      <li><strong>Web Server</strong> — Nginx or Apache is required to proxy requests</li>
                    )}
                  </>
                ) : formData.type === 'rust' ? (
                  <>
                    {(binariesStatus.rust || []).length === 0 && (
                      <li><strong>Rust</strong> — At least one Rust toolchain version is required</li>
                    )}
                    {binariesStatus.nginx.length === 0 && binariesStatus.apache.length === 0 && (
                      <li><strong>Web Server</strong> — Nginx or Apache is required to proxy requests</li>
                    )}
                  </>
                ) : (
                  <>
                    {binariesStatus.php.length === 0 && (
                      <li><strong>PHP</strong> — At least one PHP version is required</li>
                    )}
                    {binariesStatus.nginx.length === 0 && binariesStatus.apache.length === 0 && (
                      <li><strong>Web Server</strong> — Nginx or Apache is required</li>
                    )}
                  </>
                )}
              </ul>
              <Link
                to="/binaries"
                className="inline-flex items-center gap-2 px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                Go to Binary Manager
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Show wizard only if binaries are available */}
      {!binariesStatus.loading && hasRequiredBinaries() && (
        <>
          {/* Progress Steps */}
          <div className="mb-8">
            <div className="flex items-center justify-between">
              {WIZARD_STEPS.map((step, index) => (
                <React.Fragment key={step.id}>
                  <div className="flex flex-col items-center">
                    <div
                      className={clsx(
                        'w-10 h-10 rounded-full flex items-center justify-center mb-2 transition-colors',
                        index < currentStep
                          ? 'bg-green-500 text-white'
                          : index === currentStep
                            ? 'bg-primary-600 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                      )}
                    >
                      {index < currentStep ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <step.icon className="w-5 h-5" />
                      )}
                    </div>
                    <span
                      className={clsx(
                        'text-xs font-medium',
                        index <= currentStep
                          ? 'text-gray-900 dark:text-white'
                          : 'text-gray-500 dark:text-gray-400'
                      )}
                    >
                      {step.title}
                    </span>
                  </div>
                  {index < WIZARD_STEPS.length - 1 && (
                    <div
                      className={clsx(
                        'flex-1 h-0.5 mx-4 mb-6',
                        index < currentStep ? 'bg-green-500' : 'bg-gray-200 dark:bg-gray-700'
                      )}
                    />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Step Content */}
          <div className="card p-8 mb-8">
            {currentStep === 0 && (
              <StepProjectType
                formData={formData}
                updateFormData={updateFormData}
                onImportProject={handleImportProject}
              />
            )}
            {currentStep === 1 && (
              <StepDetails
                formData={formData}
                updateFormData={updateFormData}
                onSelectPath={handleSelectPath}
                availablePhpVersions={binariesStatus.php}
                setPathManuallySet={setPathManuallySet}
                defaultProjectsPath={defaultProjectsPath}
                serviceConfig={serviceConfig}
                binariesStatus={binariesStatus}
                gitStatus={gitStatus}
                sshKeyInfo={sshKeyInfo}
                setSshKeyInfo={setSshKeyInfo}
                testingAuth={testingAuth}
                setTestingAuth={setTestingAuth}
                authTestResult={authTestResult}
                setAuthTestResult={setAuthTestResult}
                generatingSshKey={generatingSshKey}
                sshKeyError={sshKeyError}
                setGeneratingSshKey={setGeneratingSshKey}
                setSshKeyError={setSshKeyError}
              />
            )}
            {currentStep === 2 && (
              <StepServices
                formData={formData}
                updateFormData={updateFormData}
                binariesStatus={binariesStatus}
                serviceConfig={serviceConfig}
              />
            )}
            {currentStep === 3 && (
              <StepDomain
                formData={formData}
                updateFormData={updateFormData}
                binariesStatus={binariesStatus}
                serviceConfig={serviceConfig}
                defaultTld={settings?.settings?.defaultTld || 'test'}
              />
            )}
            {currentStep === 4 && <StepReview formData={formData} />}
          </div>

          {/* Navigation */}
          <div className="flex justify-between">
            <button
              onClick={handleBack}
              disabled={currentStep === 0}
              className="btn-secondary"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {currentStep < WIZARD_STEPS.length - 1 ? (
              <button
                onClick={handleNext}
                disabled={!canProceed()}
                className="btn-primary"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleCreate}
                disabled={isCreating}
                className="btn-success"
              >
                {isCreating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    {formData.installFresh && (formData.type === 'laravel' || formData.type === 'wordpress')
                      ? `Installing ${formData.type === 'laravel' ? 'Laravel' : 'WordPress'}...`
                      : 'Creating...'}
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Create Project
                  </>
                )}
              </button>
            )}
          </div>
        </>
      )}

      {/* Import Project Modal */}
      {showImportModal && importProjectData && (
        <ImportProjectModal
          project={importProjectData}
          onClose={() => {
            setShowImportModal(false);
            setImportProjectData(null);
          }}
          onImport={async (config) => {
            try {
              const result = await window.devbox?.projects?.registerExisting(config);
              if (result?.id) {
                await refreshProjects?.();
                navigate('/projects');
              }
            } catch (error) {
              await showAlert({
                title: error?.message?.includes('already registered') ? 'Already Registered' : 'Import Failed',
                message: error?.message || 'Failed to import project.',
                type: error?.message?.includes('already registered') ? 'warning' : 'error',
              });
            }
            setShowImportModal(false);
            setImportProjectData(null);
          }}
        />
      )}
    </div>
  );
}

function StepProjectType({ formData, updateFormData, onImportProject }) {
  const { projects } = useApp();
  const { showAlert } = useModal();

  const handleImportFolder = async () => {
    try {
      // Open folder picker dialog
      const folderPath = await window.devbox?.system.selectDirectory();
      if (!folderPath) return; // User cancelled

      const existingProject = projects.find((project) => project.path === folderPath);
      if (existingProject) {
        await showAlert({
          title: 'Already Registered',
          message: `This folder is already registered as project "${existingProject.name}"`,
          type: 'warning',
        });
        return;
      }

      // Detect project type from folder contents
      const projectInfo = await window.devbox?.projects.detectType(folderPath);

      onImportProject({
        path: folderPath,
        name: projectInfo?.name || folderPath.split(/[\\/]/).pop(),
        type: projectInfo?.type || 'custom',
      });
    } catch (error) {
      console.error('Error selecting folder:', error);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
        Select Project Type
      </h2>
      <p className="text-gray-500 dark:text-gray-400 mb-5">
        Choose the framework or runtime for your new project
      </p>

      {/* Project type cards — 3 columns, compact horizontal layout */}
      <div className="grid grid-cols-3 gap-3">
        {PROJECT_TYPES.map((type) => {
          const IconComponent = type.icon;
          const isSelected = formData.type === type.id && formData.projectSource !== 'import';
          return (
            <button
              key={type.id}
              onClick={() => updateFormData({
                type: type.id,
                projectSource: 'new',
                ...(type.id === 'python' ? { appPort: 8000 } : {}),
                ...(type.id === 'go' || type.id === 'rust' ? { appPort: 8080 } : {}),
              })}
              className={clsx(
                'flex items-start gap-3 p-4 rounded-xl border-2 text-left transition-all',
                isSelected
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20 shadow-sm'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800/40'
              )}
            >
              {/* Icon pill */}
              <div className={clsx(
                'flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center',
                isSelected ? 'bg-primary-100 dark:bg-primary-900/40' : 'bg-gray-100 dark:bg-gray-700/60'
              )}>
                <IconComponent className={clsx('w-5 h-5', type.iconColor)} />
              </div>

              {/* Text */}
              <div className="min-w-0">
                <p className={clsx(
                  'text-sm font-semibold leading-tight',
                  isSelected ? 'text-primary-700 dark:text-primary-300' : 'text-gray-900 dark:text-white'
                )}>
                  {type.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-snug line-clamp-2">
                  {type.description}
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {type.features.map((feature) => (
                    <span key={feature} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                      {feature}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}

        {/* Import button as the 6th grid cell — fits naturally in the 3-col grid */}
        <button
          onClick={handleImportFolder}
          className={clsx(
            'flex items-start gap-3 p-4 rounded-xl border-2 border-dashed text-left transition-all',
            formData.projectSource === 'import'
              ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
              : 'border-gray-300 dark:border-gray-600 hover:border-primary-400 dark:hover:border-primary-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
          )}
        >
          <div className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center bg-gray-100 dark:bg-gray-700/60">
            <FolderOpen className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 leading-tight">
              Import Project
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">
              Open an existing project folder
            </p>
          </div>
        </button>
      </div>

      {/* WordPress Version Selection */}
      {formData.type === 'wordpress' && (
        <div className="mt-5 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200 dark:border-blue-800">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            WordPress Version
          </label>
          <select
            value={formData.wordpressVersion}
            onChange={(e) => updateFormData({ wordpressVersion: e.target.value })}
            className="input w-full max-w-xs"
          >
            <option value="latest">Latest (Recommended)</option>
            <option value="6.8">6.8</option>
            <option value="6.7">6.7</option>
            <option value="6.6">6.6</option>
            <option value="6.5">6.5</option>
            <option value="6.4">6.4</option>
            <option value="6.3">6.3</option>
            <option value="6.2">6.2</option>
            <option value="6.1">6.1</option>
            <option value="6.0">6.0</option>
            <option value="5.9">5.9 (PHP 5.6+)</option>
            <option value="5.8">5.8 (PHP 5.6+)</option>
          </select>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            WordPress 6.4+ requires PHP 7.4 or higher. Older versions support PHP 5.6+.
          </p>
        </div>
      )}
    </div>
  );
}

function StepDetails({
  formData,
  updateFormData,
  onSelectPath,
  availablePhpVersions,
  setPathManuallySet,
  defaultProjectsPath,
  serviceConfig,
  binariesStatus,
  gitStatus,
  sshKeyInfo,
  setSshKeyInfo,
  testingAuth,
  setTestingAuth,
  authTestResult,
  setAuthTestResult,
  generatingSshKey,
  sshKeyError,
  setGeneratingSshKey,
  setSshKeyError,
}) {
  const { showConfirm } = useModal();

  // Use available (installed) versions - these already include custom imported versions
  // Sort them in descending order (newest first)
  const phpVersions = (availablePhpVersions || []).slice().sort((a, b) => {
    const aNum = parseFloat(a) || 0;
    const bNum = parseFloat(b) || 0;
    return bNum - aNum;
  });
  const hasNoPhpInstalled = phpVersions.length === 0;

  // Handle repository URL change with auto-extraction of project name
  const handleRepoUrlChange = (url) => {
    updateFormData({ repositoryUrl: url });
    setAuthTestResult(null);

    // Try to extract project name from URL
    if (url && !formData.name) {
      const match = url.match(/\/([^/]+?)(?:\.git)?$/);
      if (match) {
        const projectName = match[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        updateFormData({ name: projectName, repositoryUrl: url });
      }
    }
  };

  // Handle test connection
  const handleTestConnection = async () => {
    if (!formData.repositoryUrl) return;

    setTestingAuth(true);
    setAuthTestResult(null);

    try {
      const result = await window.devbox?.git?.testAuth(formData.repositoryUrl, {
        authType: formData.authType,
        accessToken: formData.accessToken,
      });
      setAuthTestResult(result);
    } catch (error) {
      setAuthTestResult({ success: false, error: error.message });
    } finally {
      setTestingAuth(false);
    }
  };

  // Handle SSH key generation
  const handleGenerateSshKey = async () => {
    setGeneratingSshKey(true);
    setSshKeyError(null);

    try {
      const result = await window.devbox?.git?.generateSshKey();
      if (result?.success) {
        setSshKeyInfo({ exists: true, publicKey: result.publicKey });
      } else {
        setSshKeyError(result?.error || 'Failed to generate SSH key');
      }
    } catch (error) {
      setSshKeyError(error.message || 'Failed to generate SSH key');
    } finally {
      setGeneratingSshKey(false);
    }
  };

  // Handle copy SSH key to clipboard
  const handleCopySshKey = () => {
    if (sshKeyInfo.publicKey) {
      navigator.clipboard.writeText(sshKeyInfo.publicKey);
    }
  };

  // Handle regenerate SSH key
  const handleRegenerateSshKey = async () => {
    // Use custom modal instead of window.confirm() to avoid Electron focus issues
    const confirmed = await showConfirm({
      type: 'warning',
      title: 'Regenerate SSH Key',
      message: 'Are you sure you want to generate a new SSH key?',
      detail: 'You will need to update your Git provider with the new public key.',
      confirmText: 'Regenerate',
      confirmStyle: 'warning',
    });

    if (!confirmed) {
      return;
    }

    setGeneratingSshKey(true);
    setSshKeyError(null);

    try {
      const result = await window.devbox?.git?.regenerateSshKey();
      if (result?.success) {
        setSshKeyInfo({ exists: true, publicKey: result.publicKey });
      } else {
        setSshKeyError(result?.error || 'Failed to regenerate SSH key');
      }
    } catch (error) {
      setSshKeyError(error.message || 'Failed to regenerate SSH key');
    } finally {
      setGeneratingSshKey(false);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
        Project Details
      </h2>
      <p className="text-gray-500 dark:text-gray-400 mb-6">
        Configure the basic settings for your project
      </p>

      <div className="space-y-6">
        {/* Project Source Selection - Available for framework and Node.js projects */}
        {(formData.type === 'laravel' || formData.type === 'custom' || formData.type === 'nodejs') && (
          <div>
            <label className="label">Project Source</label>
            <div className={clsx('gap-4', gitStatus?.available || gitStatus?.checking ? 'grid grid-cols-2' : 'grid grid-cols-1')}>
              <button
                onClick={() => updateFormData({ projectSource: 'new', repositoryUrl: '', authType: 'public' })}
                className={clsx(
                  'p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                  formData.projectSource === 'new'
                    ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                )}
              >
                <Plus className="w-6 h-6 text-primary-500" />
                <div>
                  <span className="font-medium text-gray-900 dark:text-white">Create New</span>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Start a fresh project</p>
                </div>
              </button>
              {(gitStatus?.available || gitStatus?.checking) && (
                <button
                  onClick={() => updateFormData({ projectSource: 'clone', installFresh: false })}
                  disabled={gitStatus?.checking}
                  className={clsx(
                    'p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3',
                    formData.projectSource === 'clone'
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600',
                    gitStatus?.checking && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <GitBranch className="w-6 h-6 text-green-500" />
                  <div>
                    <span className="font-medium text-gray-900 dark:text-white">Clone Repository</span>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {gitStatus?.checking ? 'Checking Git...' : 'From GitHub, GitLab, etc.'}
                    </p>
                  </div>
                </button>
              )}
            </div>

            {!gitStatus?.available && !gitStatus?.checking && (
              <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-5 h-5" />
                  <span className="font-medium">Git is not installed</span>
                </div>
                <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">
                  Clone Repository is hidden until Git is available. Install Portable Git from the <Link to="/binaries" className="underline font-medium">Binary Manager</Link> or add Git to your system PATH.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Repository URL input - only shown for clone */}
        {formData.projectSource === 'clone' && gitStatus?.available && (
          <>
            <div>
              <label className="label">Repository URL</label>
              <input
                type="text"
                value={formData.repositoryUrl}
                onChange={(e) => handleRepoUrlChange(e.target.value)}
                className="input"
                placeholder="https://github.com/user/repo.git or git@github.com:user/repo.git"
              />
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Enter the full URL to clone the repository
              </p>
            </div>

            {/* Authentication Type */}
            <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
              <label className="label mb-3">Authentication</label>
              <div className="space-y-3">
                {/* Public */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="radio"
                    checked={formData.authType === 'public'}
                    onChange={() => updateFormData({ authType: 'public', accessToken: '' })}
                    className="w-4 h-4 text-primary-600"
                  />
                  <div className="flex-1">
                    <span className="font-medium text-gray-900 dark:text-white">Public Repository</span>
                    <p className="text-sm text-gray-500 dark:text-gray-400">No authentication required</p>
                  </div>
                </label>

                {/* Access Token */}
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    checked={formData.authType === 'token'}
                    onChange={() => updateFormData({ authType: 'token' })}
                    className="w-4 h-4 text-primary-600 mt-1"
                  />
                  <div className="flex-1">
                    <span className="font-medium text-gray-900 dark:text-white">Personal Access Token</span>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">For private repositories (HTTPS)</p>
                    {formData.authType === 'token' && (
                      <input
                        type="password"
                        value={formData.accessToken}
                        onChange={(e) => updateFormData({ accessToken: e.target.value })}
                        className="input w-full"
                        placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                      />
                    )}
                  </div>
                </label>

                {/* SSH */}
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    checked={formData.authType === 'ssh'}
                    onChange={() => updateFormData({ authType: 'ssh' })}
                    className="w-4 h-4 text-primary-600 mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 dark:text-white">SSH Key</span>
                      <span className="text-xs px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-full">
                        More Secure
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">For private repositories (SSH)</p>
                    {formData.authType === 'ssh' && (
                      <div className="space-y-2">
                        {sshKeyInfo.exists ? (
                          <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-lg">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Public Key (add this to your Git provider)
                              </span>
                              <div className="flex gap-2">
                                <button
                                  onClick={handleCopySshKey}
                                  className="btn-sm btn-secondary"
                                  title="Copy to clipboard"
                                >
                                  <Copy className="w-4 h-4" />
                                  Copy
                                </button>
                                <button
                                  onClick={handleRegenerateSshKey}
                                  disabled={generatingSshKey}
                                  className="btn-sm btn-secondary"
                                  title="Generate a new SSH key"
                                >
                                  {generatingSshKey ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <RefreshCw className="w-4 h-4" />
                                  )}
                                  New Key
                                </button>
                              </div>
                            </div>
                            <code className="text-xs text-gray-600 dark:text-gray-400 break-all block">
                              {sshKeyInfo.publicKey}
                            </code>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <button
                              onClick={handleGenerateSshKey}
                              disabled={generatingSshKey}
                              className="btn-secondary"
                            >
                              {generatingSshKey ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Generating...
                                </>
                              ) : (
                                <>
                                  <Key className="w-4 h-4" />
                                  Generate SSH Key
                                </>
                              )}
                            </button>
                            {sshKeyError && (
                              <p className="text-sm text-red-600 dark:text-red-400">
                                {sshKeyError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </label>
              </div>

              {/* Test Connection Button */}
              {formData.repositoryUrl && (
                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleTestConnection}
                      disabled={testingAuth}
                      className="btn-secondary"
                    >
                      {testingAuth ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Testing...
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          Test Connection
                        </>
                      )}
                    </button>
                    {authTestResult && (
                      <span className={clsx(
                        'text-sm font-medium',
                        authTestResult.success ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                      )}>
                        {authTestResult.success ? '✓ Connected successfully!' : `✗ ${authTestResult.error}`}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <div>
          <label className="label">Project Name</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => updateFormData({ name: e.target.value })}
            className="input"
            placeholder="My Awesome Project"
          />
        </div>

        <div>
          <label className="label">Project Path</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={formData.path}
              onChange={(e) => {
                setPathManuallySet(true);
                updateFormData({ path: e.target.value });
              }}
              className="input flex-1"
              placeholder={defaultProjectsPath ? `${defaultProjectsPath}${navigator.platform.toLowerCase().includes('win') ? '\\' : '/'}your-project-name` : '/path/to/project'}
            />
            <button onClick={onSelectPath} className="btn-secondary">
              <Folder className="w-4 h-4" />
              Browse
            </button>
          </div>
          {!defaultProjectsPath && (
            <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">
              Tip: Set a default projects directory in Settings to auto-generate paths. Portable installs can use the app's Projects folder.
            </p>
          )}
        </div>

        {/* PHP Version - only for PHP-based projects */}
        {!PROXY_PROJECT_TYPES.includes(formData.type) && (
          <div>
            <label className="label">PHP Version</label>
            {hasNoPhpInstalled ? (
              <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-5 h-5" />
                  <span className="font-medium">No PHP versions installed</span>
                </div>
                <p className="text-sm text-amber-600 dark:text-amber-400 mt-1">
                  Please install at least one PHP version from the Binary Manager before creating a project.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-2">
                {phpVersions.map((version) => (
                  <button
                    key={version}
                    onClick={() => updateFormData({ phpVersion: version })}
                    className={clsx(
                      'py-3 px-4 rounded-lg border-2 font-medium transition-all',
                      formData.phpVersion === version
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                    )}
                  >
                    {formatPhpRuntimeLabel(version)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Node.js-specific fields */}
        {formData.type === 'nodejs' && (
          <div className="p-5 bg-green-50/60 dark:bg-green-900/15 border border-green-200 dark:border-green-800/70 rounded-xl space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-green-200/80 dark:border-green-800/60">
              <span className="w-7 h-7 rounded-lg bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 inline-flex items-center justify-center shrink-0">
                <svg viewBox="0 0 448 512" className="w-4 h-4" fill="currentColor"><path d="M224 508c-6.7 0-13.5-1.8-19.4-5.2l-61.7-36.5c-9.2-5.2-4.7-7-1.7-8 12.3-4.3 14.8-5.2 27.9-12.7 1.4-.8 3.2-.5 4.6.4l47.4 28.1c1.7 1 4.1 1 5.7 0l184.7-106.6c1.7-1 2.8-3 2.8-5V149.3c0-2.1-1.1-4-2.9-5.1L226.8 37.7c-1.7-1-4-1-5.7 0L36.6 144.3c-1.8 1-2.9 3-2.9 5.1v213.1c0 2 1.1 4 2.9 4.9l50.6 29.2c27.5 13.7 44.3-2.4 44.3-18.7V167.5c0-3 2.4-5.3 5.4-5.3h23.4c2.9 0 5.4 2.3 5.4 5.3V378c0 36.6-20 57.6-54.7 57.6-10.7 0-19.1 0-42.5-11.6l-48.4-27.9C8.1 389.2.7 376.3.7 362.4V149.3c0-13.8 7.4-26.8 19.4-33.7L204.6 8.9c11.7-6.6 27.2-6.6 38.8 0l184.7 106.7c12 6.9 19.4 19.8 19.4 33.7v213.1c0 13.8-7.4 26.7-19.4 33.7L243.4 502.8c-5.9 3.4-12.6 5.2-19.4 5.2zm149.1-210.1c0-39.9-27-50.5-83.7-58-57.4-7.6-63.2-11.5-63.2-24.9 0-11.1 4.9-25.9 47.4-25.9 37.9 0 51.9 8.2 57.7 33.8.5 2.4 2.7 4.2 5.2 4.2h24c1.5 0 2.9-.6 3.9-1.7s1.5-2.6 1.4-4.1c-3.7-44.1-33-64.6-92.2-64.6-52.7 0-84.1 22.2-84.1 59.5 0 40.4 31.3 51.6 81.8 56.6 60.5 5.9 65.2 14.8 65.2 26.7 0 20.6-16.6 29.4-55.5 29.4-48.9 0-59.6-12.3-63.2-36.6-.4-2.6-2.6-4.5-5.3-4.5h-23.9c-3 0-5.3 2.4-5.3 5.3 0 31.1 16.9 68.2 97.8 68.2 58.4-.1 92-23.2 92-63.4z" /></svg>
              </span>
              <div>
                <h4 className="text-sm font-semibold text-green-900 dark:text-green-100 leading-tight">Node.js Configuration</h4>
                <p className="text-xs text-green-700/80 dark:text-green-300/80">Choose framework, runtime version, internal port, and start command</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label text-green-800 dark:text-green-200">Framework <span className="font-normal opacity-70">(Optional)</span></label>
                <select
                  value={formData.nodeFramework}
                  onChange={(e) => {
                    const framework = e.target.value;
                    const defaultCommands = {
                      '': 'npm start',
                      express: 'node index.js',
                      fastify: 'node index.js',
                      nestjs: 'npm run start:dev',
                      nextjs: 'npm run dev',
                      nuxtjs: 'npm run dev',
                      koa: 'node index.js',
                      hapi: 'node index.js',
                      adonisjs: 'node ace serve --watch',
                      remix: 'npm run dev',
                      sveltekit: 'npm run dev',
                      strapi: 'npm run develop',
                      elysia: 'bun run dev',
                    };
                    const defaultPorts = {
                      '': 3000,
                      express: 3000,
                      fastify: 3000,
                      nestjs: 3000,
                      nextjs: 3000,
                      nuxtjs: 3000,
                      koa: 3000,
                      hapi: 3000,
                      adonisjs: 3333,
                      remix: 3000,
                      sveltekit: 5173,
                      strapi: 1337,
                      elysia: 3000,
                    };
                    updateFormData({
                      nodeFramework: framework,
                      nodeStartCommand: defaultCommands[framework] || 'npm start',
                      nodePort: defaultPorts[framework] || 3000,
                    });
                  }}
                  className="input w-full"
                >
                  <option value="">None (vanilla Node.js)</option>
                  <optgroup label="Backend Frameworks">
                    <option value="express">Express</option>
                    <option value="fastify">Fastify</option>
                    <option value="nestjs">NestJS</option>
                    <option value="koa">Koa</option>
                    <option value="hapi">Hapi</option>
                    <option value="adonisjs">AdonisJS</option>
                    <option value="elysia">Elysia (Bun)</option>
                  </optgroup>
                  <optgroup label="Full-Stack Frameworks">
                    <option value="nextjs">Next.js</option>
                    <option value="nuxtjs">Nuxt.js</option>
                    <option value="remix">Remix</option>
                    <option value="sveltekit">SvelteKit</option>
                  </optgroup>
                  <optgroup label="Headless CMS">
                    <option value="strapi">Strapi</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="label text-green-800 dark:text-green-200">Node.js Version</label>
                {(binariesStatus.nodejs || []).length === 0 ? (
                  <div className="px-3 py-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    No Node.js versions installed
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(binariesStatus.nodejs || []).map((version) => (
                      <button
                        key={version}
                        type="button"
                        onClick={() => updateFormData({ services: { ...formData.services, nodejsVersion: version, nodejs: true } })}
                        className={clsx(
                          'px-3.5 py-2 rounded-lg border-2 font-medium transition-all text-sm',
                          formData.services.nodejsVersion === version
                            ? 'border-green-500 bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200 shadow-2xs'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                        )}
                      >
                        v{version}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label text-green-800 dark:text-green-200">Application Port</label>
                <input
                  id="nodejs-port"
                  type="number"
                  min="1024"
                  max="65535"
                  value={formData.nodePort}
                  onChange={(e) => updateFormData({ nodePort: parseInt(e.target.value, 10) || 3000 })}
                  className="input w-full font-mono"
                  placeholder="3000"
                />
              </div>

              <div className="md:col-span-2">
                <label className="label text-green-800 dark:text-green-200">Start Command</label>
                <input
                  id="nodejs-start-command"
                  type="text"
                  value={formData.nodeStartCommand}
                  onChange={(e) => updateFormData({ nodeStartCommand: e.target.value })}
                  className="input w-full font-mono"
                  placeholder="npm start"
                />
              </div>
            </div>
          </div>
        )}

        {/* Python-specific fields */}
        {formData.type === 'python' && (
          <div className="p-5 bg-amber-50/60 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/70 rounded-xl space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-amber-200/80 dark:border-amber-800/60">
              <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center text-sm shrink-0">🐍</span>
              <div>
                <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-100 leading-tight">Python Configuration</h4>
                <p className="text-xs text-amber-700/80 dark:text-amber-300/80">Choose framework, Python version, internal port, and start command</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label text-amber-800 dark:text-amber-200">Framework</label>
                <select
                  value={formData.pythonFramework}
                  onChange={(e) => {
                    const framework = e.target.value;
                    const port = formData.appPort || 8000;
                    const defaultCommands = {
                      django: `python manage.py runserver 127.0.0.1:${port}`,
                      fastapi: `python -m uvicorn main:app --host 127.0.0.1 --port ${port} --reload`,
                      flask: 'python app.py',
                      '': 'python server.py',
                    };
                    updateFormData({
                      pythonFramework: framework,
                      pythonStartCommand: defaultCommands[framework] || 'python server.py',
                    });
                  }}
                  className="input w-full"
                >
                  <option value="django">Django (Full-Stack Web Framework)</option>
                  <option value="fastapi">FastAPI (Modern Async API)</option>
                  <option value="flask">Flask (Lightweight Microframework)</option>
                  <option value="">None (Vanilla Python HTTP)</option>
                </select>
              </div>

              <div>
                <label className="label text-amber-800 dark:text-amber-200">Python Version</label>
                <div className="flex flex-wrap gap-2">
                  {(binariesStatus.python || []).map((version) => (
                    <button
                      key={version}
                      type="button"
                      onClick={() => updateFormData({ services: { ...formData.services, pythonVersion: version, python: true } })}
                      className={clsx(
                        'px-3.5 py-2 rounded-lg border-2 font-medium transition-all text-sm',
                        formData.services.pythonVersion === version
                          ? 'border-amber-500 bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 shadow-2xs'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      )}
                    >
                      v{version}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label text-amber-800 dark:text-amber-200">Application Port</label>
                <input
                  id="python-port"
                  type="number"
                  min="1024"
                  max="65535"
                  value={formData.appPort || 8000}
                  onChange={(e) => {
                    const prevPort = formData.appPort || 8000;
                    const nextPort = parseInt(e.target.value, 10) || 8000;
                    const nextCmd = (formData.pythonStartCommand || '')
                      .replace(new RegExp(`(runserver\\s+(?:127\\.0\\.0\\.1|0\\.0\\.0\\.0|localhost):)${prevPort}\\b`), `$1${nextPort}`)
                      .replace(new RegExp(`(--port\\s+)${prevPort}\\b`), `$1${nextPort}`);
                    updateFormData({ appPort: nextPort, pythonStartCommand: nextCmd });
                  }}
                  className="input w-full font-mono"
                  placeholder="8000"
                />
              </div>

              <div className="md:col-span-2">
                <label className="label text-amber-800 dark:text-amber-200">Start Command</label>
                <input
                  id="python-start-command"
                  type="text"
                  value={formData.pythonStartCommand}
                  onChange={(e) => updateFormData({ pythonStartCommand: e.target.value })}
                  className="input w-full font-mono"
                  placeholder="python manage.py runserver 127.0.0.1:8000"
                />
              </div>
            </div>
          </div>
        )}

        {/* Go-specific fields */}
        {formData.type === 'go' && (
          <div className="p-5 bg-cyan-50/60 dark:bg-cyan-900/15 border border-cyan-200 dark:border-cyan-800/70 rounded-xl space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-cyan-200/80 dark:border-cyan-800/60">
              <span className="w-7 h-7 rounded-lg bg-cyan-100 dark:bg-cyan-900/40 text-cyan-800 dark:text-cyan-200 inline-flex items-center justify-center text-xs font-extrabold tracking-tight shrink-0">Go</span>
              <div>
                <h4 className="text-sm font-semibold text-cyan-900 dark:text-cyan-100 leading-tight">Go Configuration</h4>
                <p className="text-xs text-cyan-700/80 dark:text-cyan-300/80">Choose framework, Go toolchain version, internal port, and start command</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label text-cyan-800 dark:text-cyan-200">Framework</label>
                <select
                  value={formData.goFramework}
                  onChange={(e) => updateFormData({ goFramework: e.target.value, appPort: formData.appPort || 8080 })}
                  className="input w-full"
                >
                  <option value="nethttp">Standard net/http (Zero dependencies)</option>
                  <option value="gin">Gin</option>
                  <option value="fiber">Fiber</option>
                  <option value="echo">Echo</option>
                </select>
              </div>

              <div>
                <label className="label text-cyan-800 dark:text-cyan-200">Go Version</label>
                <div className="flex flex-wrap gap-2">
                  {(binariesStatus.go || []).map((version) => (
                    <button
                      key={version}
                      type="button"
                      onClick={() => updateFormData({ services: { ...formData.services, goVersion: version, go: true } })}
                      className={clsx(
                        'px-3.5 py-2 rounded-lg border-2 font-medium transition-all text-sm',
                        formData.services.goVersion === version
                          ? 'border-cyan-500 bg-cyan-100 dark:bg-cyan-900/40 text-cyan-900 dark:text-cyan-100 shadow-2xs'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      )}
                    >
                      v{version}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label text-cyan-800 dark:text-cyan-200">Application Port</label>
                <input
                  id="go-port"
                  type="number"
                  min="1024"
                  max="65535"
                  value={formData.appPort || 8080}
                  onChange={(e) => updateFormData({ appPort: parseInt(e.target.value, 10) || 8080 })}
                  className="input w-full font-mono"
                  placeholder="8080"
                />
              </div>

              <div className="md:col-span-2">
                <label className="label text-cyan-800 dark:text-cyan-200">Start Command</label>
                <input
                  id="go-start-command"
                  type="text"
                  value={formData.goStartCommand}
                  onChange={(e) => updateFormData({ goStartCommand: e.target.value })}
                  className="input w-full font-mono"
                  placeholder="go run ."
                />
              </div>
            </div>
          </div>
        )}

        {/* Rust-specific fields */}
        {formData.type === 'rust' && (
          <div className="p-5 bg-orange-50/60 dark:bg-orange-900/15 border border-orange-200 dark:border-orange-800/70 rounded-xl space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-orange-200/80 dark:border-orange-800/60">
              <span className="w-7 h-7 rounded-lg bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 inline-flex items-center justify-center text-sm shrink-0">🦀</span>
              <div>
                <h4 className="text-sm font-semibold text-orange-900 dark:text-orange-100 leading-tight">Rust Configuration</h4>
                <p className="text-xs text-orange-700/80 dark:text-orange-300/80">Choose framework, Rust toolchain version, internal port, and start command</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label text-orange-800 dark:text-orange-200">Framework</label>
                <select
                  value={formData.rustFramework}
                  onChange={(e) => updateFormData({ rustFramework: e.target.value, appPort: formData.appPort || 8080 })}
                  className="input w-full"
                >
                  <option value="std">Standard (Zero-dependency TcpListener)</option>
                  <option value="axum">Axum + Tokio</option>
                  <option value="actix">Actix Web</option>
                </select>
              </div>

              <div>
                <label className="label text-orange-800 dark:text-orange-200">Rust Toolchain Version</label>
                <div className="flex flex-wrap gap-2">
                  {(binariesStatus.rust || []).map((version) => (
                    <button
                      key={version}
                      type="button"
                      onClick={() => updateFormData({ services: { ...formData.services, rustVersion: version, rust: true } })}
                      className={clsx(
                        'px-3.5 py-2 rounded-lg border-2 font-medium transition-all text-sm',
                        formData.services.rustVersion === version
                          ? 'border-orange-500 bg-orange-100 dark:bg-orange-900/40 text-orange-900 dark:text-orange-100 shadow-2xs'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      )}
                    >
                      v{version}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label text-orange-800 dark:text-orange-200">Application Port</label>
                <input
                  id="rust-port"
                  type="number"
                  min="1024"
                  max="65535"
                  value={formData.appPort || 8080}
                  onChange={(e) => updateFormData({ appPort: parseInt(e.target.value, 10) || 8080 })}
                  className="input w-full font-mono"
                  placeholder="8080"
                />
              </div>

              <div className="md:col-span-2">
                <label className="label text-orange-800 dark:text-orange-200">Start Command</label>
                <input
                  id="rust-start-command"
                  type="text"
                  value={formData.rustStartCommand}
                  onChange={(e) => updateFormData({ rustStartCommand: e.target.value })}
                  className="input w-full font-mono"
                  placeholder="cargo run"
                />
              </div>
            </div>
          </div>
        )}

        {/* Fresh Install Toggle - only for new projects */}
        {formData.projectSource === 'new' && (formData.type === 'laravel' || formData.type === 'wordpress') && (
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.installFresh}
                onChange={(e) => updateFormData({ installFresh: e.target.checked })}
                className="w-5 h-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <div>
                <span className="font-medium text-gray-900 dark:text-white">
                  Install Fresh {formData.type === 'laravel' ? 'Laravel' : 'WordPress'}
                </span>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formData.type === 'laravel'
                    ? 'Run "composer create-project laravel/laravel" to set up a new Laravel installation'
                    : 'Download and install a fresh WordPress copy'}
                </p>
              </div>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

function StepServices({ formData, updateFormData, binariesStatus }) {
  const DB_SERVICES = ['mysql', 'mariadb', 'postgresql', 'mongodb'];

  const toggleService = (service) => {
    const isDatabase = DB_SERVICES.includes(service);
    const isEnabling = !formData.services[service];

    if (isDatabase && isEnabling) {
      // Deselect all other databases when enabling one
      const exclusions = DB_SERVICES.reduce((acc, db) => {
        if (db !== service) acc[db] = false;
        return acc;
      }, {});
      updateFormData({
        services: {
          ...formData.services,
          ...exclusions,
          [service]: true,
        },
      });
    } else {
      updateFormData({
        services: {
          ...formData.services,
          [service]: !formData.services[service],
        },
      });
    }
  };

  const updateServiceVersion = (service, version) => {
    updateFormData({
      services: {
        ...formData.services,
        [`${service}Version`]: version,
      },
    });
  };

  // Build services list dynamically based on installed binaries
  const allServices = [
    {
      id: 'mysql',
      name: 'MySQL',
      description: 'Relational database for data storage',
      icon: '🗄️',
      versions: binariesStatus?.mysql || [],
      isDatabase: true,
    },
    {
      id: 'mariadb',
      name: 'MariaDB',
      description: 'MySQL-compatible database with extra features',
      icon: '🗃️',
      versions: binariesStatus?.mariadb || [],
      isDatabase: true,
    },
    {
      id: 'redis',
      name: 'Redis',
      description: 'In-memory cache and session storage',
      icon: '⚡',
      versions: binariesStatus?.redis || [],
    },
    {
      id: 'postgresql',
      name: 'PostgreSQL',
      description: 'Advanced open-source relational database',
      icon: '🐘',
      versions: binariesStatus?.postgresql || [],
      isDatabase: true,
    },
    {
      id: 'mongodb',
      name: 'MongoDB',
      description: 'NoSQL document database',
      icon: '🍃',
      versions: binariesStatus?.mongodb || [],
      isDatabase: true,
    },
    {
      id: 'python',
      name: 'Python',
      description: 'Python runtime for scripts and tools',
      icon: '🐍',
      versions: binariesStatus?.python || [],
    },
    {
      id: 'go',
      name: 'Go',
      description: 'Go toolchain for CLI & backend services',
      icon: 'Go',
      versions: binariesStatus?.go || [],
    },
    {
      id: 'rust',
      name: 'Rust',
      description: 'Rust & Cargo toolchain for native builds',
      icon: '🦀',
      versions: binariesStatus?.rust || [],
    },
    {
      id: 'memcached',
      name: 'Memcached',
      description: 'Distributed memory caching system',
      icon: '💾',
      versions: binariesStatus?.memcached || [],
    },
    {
      id: 'minio',
      name: 'MinIO',
      description: 'S3-compatible local object storage',
      icon: '🪣',
      versions: binariesStatus?.minio ? ['latest'] : [],
    },
    {
      id: 'nodejs',
      name: 'Node.js',
      description: 'JavaScript runtime for frontend builds',
      icon: <NodeJsIcon className="w-6 h-6 text-green-600" />,
      versions: binariesStatus?.nodejs || [],
    },
    {
      id: 'queue',
      name: 'Queue Worker',
      description: 'Background job processing (Laravel)',
      icon: '⚙️',
      laravelOnly: true,
      versions: ['enabled'], // Always available if Laravel is selected
    },
  ];

  // Filter to show only services with at least one version installed
  const services = allServices.filter(service => {
    // Queue worker is always available for Laravel projects
    if (service.id === 'queue') return true;
    // Hide runtime from companion services when it is already the primary project type
    if (service.id === 'nodejs' && formData.type === 'nodejs') return false;
    if (service.id === 'python' && formData.type === 'python') return false;
    if (service.id === 'go' && formData.type === 'go') return false;
    if (service.id === 'rust' && formData.type === 'rust') return false;
    // Show service if any versions installed
    return service.versions && service.versions.length > 0;
  });

  // Check if any database is available
  const hasDatabaseOptions = (binariesStatus?.mysql?.length > 0) || (binariesStatus?.mariadb?.length > 0)
    || (binariesStatus?.postgresql?.length > 0) || (binariesStatus?.mongodb?.length > 0);

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
        Configure Services
      </h2>
      <p className="text-gray-500 dark:text-gray-400 mb-6">
        Select the services and versions you need for this project
      </p>

      {/* Database Section */}
      {hasDatabaseOptions && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
            <Database className="w-4 h-4" />
            Database
            <span className="text-xs font-normal text-gray-500">(select one)</span>
          </h3>
          <div className="grid gap-3">
            {services.filter(s => s.isDatabase).map((service) => (
              <div
                key={service.id}
                className={clsx(
                  'p-4 rounded-xl border-2 transition-all',
                  formData.services[service.id]
                    ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                    : 'border-gray-200 dark:border-gray-700'
                )}
              >
                <button
                  onClick={() => toggleService(service.id)}
                  className="w-full flex items-center gap-3 text-left"
                >
                  <div className="text-2xl">{service.icon}</div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900 dark:text-white">
                      {service.name}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {service.description}
                    </p>
                  </div>
                  <div
                    className={clsx(
                      'w-6 h-6 rounded-full border-2 flex items-center justify-center',
                      formData.services[service.id]
                        ? 'border-green-500 bg-green-500'
                        : 'border-gray-300 dark:border-gray-600'
                    )}
                  >
                    {formData.services[service.id] && (
                      <Check className="w-4 h-4 text-white" />
                    )}
                  </div>
                </button>
                {/* Version selector - shown when service is enabled */}
                {formData.services[service.id] && service.versions.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                    <label className="text-xs text-gray-500 mb-2 block">Version</label>
                    <div className="flex gap-2 flex-wrap">
                      {service.versions.map(version => (
                        <button
                          key={version}
                          onClick={(e) => { e.stopPropagation(); updateServiceVersion(service.id, version); }}
                          className={clsx(
                            'px-3 py-1 rounded text-sm font-medium transition-all',
                            formData.services[`${service.id}Version`] === version
                              ? 'bg-green-500 text-white'
                              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
                          )}
                        >
                          {version}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Other Services Section */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
          <Settings className="w-4 h-4" />
          Additional Services
        </h3>
        {services.filter(s => !s.isDatabase).map((service) => {
          const disabled = service.laravelOnly && formData.type !== 'laravel';

          return (
            <div
              key={service.id}
              className={clsx(
                'p-4 rounded-xl border-2 transition-all',
                disabled
                  ? 'opacity-50 cursor-not-allowed border-gray-200 dark:border-gray-700'
                  : formData.services[service.id]
                    ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <button
                onClick={() => !disabled && toggleService(service.id)}
                disabled={disabled}
                className="w-full flex items-center gap-4 text-left"
              >
                <div className="text-2xl">{service.icon}</div>
                <div className="flex-1">
                  <h3 className="font-semibold text-gray-900 dark:text-white">
                    {service.name}
                    {service.laravelOnly && (
                      <span className="ml-2 text-xs text-gray-500">(Laravel only)</span>
                    )}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {service.description}
                  </p>
                </div>
                <div
                  className={clsx(
                    'w-6 h-6 rounded-full border-2 flex items-center justify-center',
                    formData.services[service.id]
                      ? 'border-green-500 bg-green-500'
                      : 'border-gray-300 dark:border-gray-600'
                  )}
                >
                  {formData.services[service.id] && (
                    <Check className="w-4 h-4 text-white" />
                  )}
                </div>
              </button>
              {/* Version selector for versioned services (redis, nodejs, postgresql, mongodb, python, memcached, etc.) */}
              {!['queue', 'minio'].includes(service.id) && formData.services[service.id] && service.versions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                  <label className="text-xs text-gray-500 mb-2 block">Version</label>
                  <div className="flex gap-2 flex-wrap">
                    {service.versions.map(version => (
                      <button
                        key={version}
                        onClick={(e) => { e.stopPropagation(); updateServiceVersion(service.id, version); }}
                        className={clsx(
                          'px-3 py-1 rounded text-sm font-medium transition-all',
                          formData.services[`${service.id}Version`] === version
                            ? 'bg-green-500 text-white'
                            : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
                        )}
                      >
                        {version}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* No services warning */}
      {!hasDatabaseOptions && !(binariesStatus?.redis?.length > 0) && (
        <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl">
          <p className="text-sm text-yellow-700 dark:text-yellow-300">
            <AlertTriangle className="w-4 h-4 inline mr-2" />
            No database services installed. Visit the <Link to="/binaries" className="underline">Binary Manager</Link> to download MySQL or MariaDB.
          </p>
        </div>
      )}
    </div>
  );
}

function StepDomain({ formData, updateFormData, binariesStatus, serviceConfig, defaultTld = 'test' }) {
  const { showAlert } = useModal();
  const [rootCATrusted, setRootCATrusted] = useState(null);
  const [trustingCA, setTrustingCA] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkTrust = async () => {
      try {
        const result = await window.devbox?.ssl?.isRootCATrusted?.();
        if (mounted && result && typeof result.trusted === 'boolean') {
          setRootCATrusted(result.trusted);
        }
      } catch {
        // Ignore check errors
      }
    };
    checkTrust();
    return () => {
      mounted = false;
    };
  }, []);

  const handleTrustRootCA = async () => {
    if (trustingCA) return;
    setTrustingCA(true);
    try {
      const result = await window.devbox?.ssl?.trustRootCA?.();
      if (result?.success) {
        setRootCATrusted(true);
      } else {
        await showAlert({
          title: 'Could Not Trust Root CA',
          message: result?.manual
            ? `${result.error || 'Trusting the certificate was cancelled or failed.'}\n\n${result.manual}`
            : (result?.error || 'Failed to trust the Root CA certificate.'),
          type: 'warning',
        });
      }
    } catch (error) {
      await showAlert({
        title: 'Error',
        message: error?.message || 'Failed to trust the Root CA certificate.',
        type: 'error',
      });
    } finally {
      setTrustingCA(false);
    }
  };

  const suggestedDomain = formData.name
    ? `${formData.name.toLowerCase().replace(/\s+/g, '-')}.${defaultTld}`
    : '';

  // Check if web servers are installed
  const nginxInstalled = binariesStatus.nginx && binariesStatus.nginx.length > 0;
  const apacheInstalled = binariesStatus.apache && binariesStatus.apache.length > 0;
  const supportsDirectServer = PROXY_PROJECT_TYPES.includes(formData.type);
  const directPort = formData.type === 'nodejs' ? (formData.nodePort || 3000) : (formData.appPort || (formData.type === 'python' ? 8000 : 8080));
  const isDirectServer = supportsDirectServer && formData.webServer === 'none';

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
        Domain, SSL & Web Server
      </h2>
      <p className="text-gray-500 dark:text-gray-400 mb-6">
        Configure the local domain and web server for your project
      </p>

      <div className="space-y-6">
        {/* Web Server Selection */}
        <div>
          <label className="label">Web Server</label>
          <div className={clsx('grid gap-4', supportsDirectServer ? 'grid-cols-3' : 'grid-cols-2')}>
            <button
              onClick={() => nginxInstalled && updateFormData({
                webServer: 'nginx',
                webServerVersion: binariesStatus.nginx?.[0] || '1.28'
              })}
              disabled={!nginxInstalled}
              className={clsx(
                'p-4 rounded-xl border-2 text-left transition-all',
                !nginxInstalled && 'opacity-50 cursor-not-allowed',
                formData.webServer === 'nginx'
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <div className="flex items-center gap-3">
                <Server className="w-6 h-6 text-green-500" />
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white">Nginx</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    High performance, low memory usage
                  </p>
                </div>
              </div>
              {!nginxInstalled ? (
                <div className="mt-2 flex items-center gap-1 text-amber-600 dark:text-amber-400 text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Not installed
                </div>
              ) : formData.webServer === 'nginx' ? (
                <div className="mt-2 flex items-center gap-1 text-primary-600 dark:text-primary-400 text-sm">
                  <Check className="w-4 h-4" />
                  Selected
                </div>
              ) : null}
            </button>

            <button
              onClick={() => apacheInstalled && updateFormData({
                webServer: 'apache',
                webServerVersion: binariesStatus.apache?.[0] || '2.4'
              })}
              disabled={!apacheInstalled}
              className={clsx(
                'p-4 rounded-xl border-2 text-left transition-all',
                !apacheInstalled && 'opacity-50 cursor-not-allowed',
                formData.webServer === 'apache'
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <div className="flex items-center gap-3">
                <Layers className="w-6 h-6 text-orange-500" />
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white">Apache</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    .htaccess support, flexibility
                  </p>
                </div>
              </div>
              {!apacheInstalled ? (
                <div className="mt-2 flex items-center gap-1 text-amber-600 dark:text-amber-400 text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Not installed
                </div>
              ) : formData.webServer === 'apache' ? (
                <div className="mt-2 flex items-center gap-1 text-primary-600 dark:text-primary-400 text-sm">
                  <Check className="w-4 h-4" />
                  Selected
                </div>
              ) : null}
            </button>

            {supportsDirectServer && (
              <button
                onClick={() => updateFormData({
                  webServer: 'none',
                  webServerVersion: null,
                  ssl: false,
                })}
                className={clsx(
                  'p-4 rounded-xl border-2 text-left transition-all',
                  isDirectServer
                    ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                )}
              >
                <div className="flex items-center gap-3">
                  <Zap className="w-6 h-6 text-blue-500" />
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-white">None (Direct)</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      Run directly on localhost:{directPort}
                    </p>
                  </div>
                </div>
                {isDirectServer && (
                  <div className="mt-2 flex items-center gap-1 text-primary-600 dark:text-primary-400 text-sm">
                    <Check className="w-4 h-4" />
                    Selected
                  </div>
                )}
              </button>
            )}
          </div>

          {/* Version selector for selected web server */}
          {formData.webServer === 'nginx' && binariesStatus.nginx?.length > 1 && (
            <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <label className="text-xs text-gray-600 dark:text-gray-400 mb-2 block">Nginx Version</label>
              <div className="flex gap-2 flex-wrap">
                {binariesStatus.nginx.map(version => (
                  <button
                    key={version}
                    onClick={() => updateFormData({ webServerVersion: version })}
                    className={clsx(
                      'px-3 py-1.5 rounded text-sm font-medium transition-all',
                      formData.webServerVersion === version
                        ? 'bg-primary-500 text-white'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
                    )}
                  >
                    {version}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formData.webServer === 'apache' && binariesStatus.apache?.length > 1 && (
            <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <label className="text-xs text-gray-600 dark:text-gray-400 mb-2 block">Apache Version</label>
              <div className="flex gap-2 flex-wrap">
                {binariesStatus.apache.map(version => (
                  <button
                    key={version}
                    onClick={() => updateFormData({ webServerVersion: version })}
                    className={clsx(
                      'px-3 py-1.5 rounded text-sm font-medium transition-all',
                      formData.webServerVersion === version
                        ? 'bg-primary-500 text-white'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
                    )}
                  >
                    {version}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Warning if no web servers installed */}
          {!nginxInstalled && !apacheInstalled && !supportsDirectServer && (
            <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>No web server installed. Please install Nginx or Apache from the Binary Manager.</span>
              </div>
            </div>
          )}

          {supportsDirectServer && !isDirectServer && (
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              {formData.webServer === 'nginx' ? 'Nginx' : 'Apache'} will serve your <code className="px-1 bg-gray-100 dark:bg-gray-800 rounded">.{defaultTld}</code> domain on standard port <strong>80 / 443</strong> and reverse-proxy requests internally to <code className="px-1 bg-gray-100 dark:bg-gray-800 rounded">127.0.0.1:{directPort}</code>.
            </p>
          )}
        </div>

        {isDirectServer ? (
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
            <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-1">
              Direct Localhost Mode
            </h4>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Your project will run directly on <code className="px-1.5 py-0.5 bg-blue-100 dark:bg-blue-800 rounded font-mono">http://localhost:{directPort}</code> without Nginx, Apache, SSL certificates, or Windows <code className="px-1 bg-blue-100 dark:bg-blue-800 rounded">hosts</code> file changes.
            </p>
          </div>
        ) : (
          <>
        {/* Domain Input */}
        <div>
          <label className="label">Local Domain</label>
          <input
            type="text"
            value={formData.domain}
            onChange={(e) => updateFormData({ domain: e.target.value })}
            className="input"
            placeholder={suggestedDomain || `myproject.${defaultTld}`}
          />
          {suggestedDomain && !formData.domain && (
            <button
              onClick={() => updateFormData({ domain: suggestedDomain })}
              className="mt-2 text-sm text-primary-600 hover:text-primary-700"
            >
              Use suggested: {suggestedDomain}
            </button>
          )}
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            A virtual host will be automatically created for both HTTP ({formData.domain || suggestedDomain || `myproject.${defaultTld}`})
            and HTTPS (https://{formData.domain || suggestedDomain || `myproject.${defaultTld}`})
          </p>
        </div>

        <div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.ssl}
              onChange={(e) => updateFormData({ ssl: e.target.checked })}
              className="w-5 h-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <div>
              <span className="font-medium text-gray-900 dark:text-white">
                Enable SSL (HTTPS)
              </span>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Generate a local SSL certificate for secure development
              </p>
            </div>
          </label>

          {formData.ssl && rootCATrusted === false && (
            <div className="mt-3 p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Local Root CA is not trusted yet. Trust it once so browsers load your HTTPS site without security warnings.
                </span>
              </div>
              <button
                type="button"
                onClick={handleTrustRootCA}
                disabled={trustingCA}
                className="btn-primary text-xs py-1.5 px-3 shrink-0"
              >
                {trustingCA ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Trusting...
                  </>
                ) : (
                  <>
                    <Shield className="w-3.5 h-3.5" />
                    Trust Root CA
                  </>
                )}
              </button>
            </div>
          )}

          {formData.ssl && rootCATrusted === true && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
              <Check className="w-3.5 h-3.5" />
              DevBox Pro Root CA is trusted by your system
            </p>
          )}
        </div>

        {/* Document Root */}
        <div>
          <label className="label">Document Root (Optional)</label>
          <input
            type="text"
            value={formData.documentRoot}
            onChange={(e) => updateFormData({ documentRoot: e.target.value })}
            className="input"
            placeholder={
              formData.type === 'wordpress' ? '.' :
                formData.type === 'laravel' || formData.type === 'symfony' ? 'public' :
                  'public, www, web, or .'
            }
          />
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            The folder the web server points to.
            {formData.type === 'laravel' || formData.type === 'symfony'
              ? ' Default: public'
              : formData.type === 'wordpress'
                ? ' Default: project root'
                : ' Leave empty for auto-detection (public, www, web) or project root'
            }
          </p>
        </div>
          </>
        )}

        {/* Deployment Mode */}
        <div>
          <label className="label">Deployment Mode</label>
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => updateFormData({ deploymentMode: 'global' })}
              className={clsx(
                'p-3 rounded-lg border-2 text-left transition-all',
                (formData.deploymentMode || 'global') === 'global'
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <span className="font-semibold text-sm text-gray-900 dark:text-white block">Inherit Global</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">Uses app settings</span>
            </button>
            <button
              type="button"
              onClick={() => updateFormData({ deploymentMode: 'local' })}
              className={clsx(
                'p-3 rounded-lg border-2 text-left transition-all',
                formData.deploymentMode === 'local'
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <span className="font-semibold text-sm text-gray-900 dark:text-white block">Local</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">Debug & loose security</span>
            </button>
            <button
              type="button"
              onClick={() => updateFormData({ deploymentMode: 'production' })}
              className={clsx(
                'p-3 rounded-lg border-2 text-left transition-all',
                formData.deploymentMode === 'production'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              )}
            >
              <span className="font-semibold text-sm text-gray-900 dark:text-white block">Production</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">Hardened & optimized</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepReview({ formData }) {
  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
        Review Configuration
      </h2>
      <p className="text-gray-500 dark:text-gray-400 mb-6">
        Confirm your project settings before creating
      </p>

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Project Name
            </h3>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              {formData.name}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Project Type
            </h3>
            <p className="text-lg font-semibold text-gray-900 dark:text-white capitalize">
              {formData.type}
            </p>
          </div>
          {formData.type === 'nodejs' ? (
            <>
              {formData.nodeFramework && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Framework
                  </h3>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white capitalize">
                    {{
                      express: 'Express',
                      fastify: 'Fastify',
                      nestjs: 'NestJS',
                      nextjs: 'Next.js',
                      nuxtjs: 'Nuxt.js',
                      koa: 'Koa',
                      hapi: 'Hapi',
                      adonisjs: 'AdonisJS',
                      remix: 'Remix',
                      sveltekit: 'SvelteKit',
                      strapi: 'Strapi',
                      elysia: 'Elysia',
                    }[formData.nodeFramework] || formData.nodeFramework}
                  </p>
                </div>
              )}
              <div>
                <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                  Node.js Version
                </h3>
                <p className="text-lg font-semibold text-gray-900 dark:text-white">
                  v{formData.services.nodejsVersion || '20'}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                  App Port
                </h3>
                <p className="text-lg font-semibold text-gray-900 dark:text-white font-mono">
                  {formData.nodePort}
                </p>
              </div>
            </>
          ) : formData.type === 'python' || formData.type === 'go' || formData.type === 'rust' ? (
            <>
              <div>
                <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                  {formData.type === 'python' ? 'Python Version' : formData.type === 'go' ? 'Go Version' : 'Rust Version'}
                </h3>
                <p className="text-lg font-semibold text-gray-900 dark:text-white">
                  v{formData.type === 'python'
                    ? (formData.services.pythonVersion || '3.13')
                    : formData.type === 'go'
                      ? (formData.services.goVersion || '1.27')
                      : (formData.services.rustVersion || '1.101')}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                  App Port
                </h3>
                <p className="text-lg font-semibold text-gray-900 dark:text-white font-mono">
                  {formData.appPort || (formData.type === 'python' ? 8000 : 8080)}
                </p>
              </div>
            </>
          ) : (
            <div>
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
                PHP Version
              </h3>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">
                {formatPhpRuntimeLabel(formData.phpVersion)}
              </p>
            </div>
          )}
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              {formData.webServer === 'none' ? 'URL' : 'Domain'}
            </h3>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              {formData.webServer === 'none'
                ? `http://localhost:${formData.type === 'nodejs' ? (formData.nodePort || 3000) : (formData.appPort || (formData.type === 'python' ? 8000 : 8080))}`
                : (
                  <>
                    {formData.domain || 'Auto-assigned'}
                    {formData.ssl && ' (SSL)'}
                  </>
                )}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Web Server
            </h3>
            <p className="text-lg font-semibold text-gray-900 dark:text-white capitalize">
              {formData.webServer === 'none' ? 'None (Direct localhost)' : formData.webServer === 'nginx' ? 'Nginx' : 'Apache'}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Deployment Mode
            </h3>
            <p className={clsx(
              'text-lg font-semibold capitalize',
              formData.deploymentMode === 'production' ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-white'
            )}>
              {formData.deploymentMode === 'production' ? 'Production Mode' : formData.deploymentMode === 'local' ? 'Local' : 'Inherit Global'}
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
            Project Path
          </h3>
          <p className="text-gray-900 dark:text-white font-mono text-sm bg-gray-100 dark:bg-gray-800 p-2 rounded">
            {formData.path}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">
            Enabled Services
          </h3>
          {(() => {
            const SERVICE_LABELS = {
              mysql:     { label: 'MySQL',      versionKey: 'mysqlVersion' },
              mariadb:   { label: 'MariaDB',    versionKey: 'mariadbVersion' },
              postgresql:{ label: 'PostgreSQL', versionKey: 'postgresqlVersion' },
              mongodb:   { label: 'MongoDB',    versionKey: 'mongodbVersion' },
              redis:     { label: 'Redis',      versionKey: 'redisVersion' },
              memcached: { label: 'Memcached',  versionKey: 'memcachedVersion' },
              nodejs:    { label: 'Node.js',    versionKey: 'nodejsVersion' },
              python:    { label: 'Python',     versionKey: 'pythonVersion' },
              go:        { label: 'Go',         versionKey: 'goVersion' },
              rust:      { label: 'Rust',       versionKey: 'rustVersion' },
              minio:     { label: 'MinIO',      versionKey: null },
              queue:     { label: 'Queue Worker', versionKey: null },
              mailpit:   { label: 'Mailpit',    versionKey: null },
            };
            const active = Object.entries(SERVICE_LABELS).filter(
              ([key]) => formData.services[key] === true
            );
            if (active.length === 0) {
              return <span className="text-gray-500 dark:text-gray-400">None selected</span>;
            }
            return (
              <div className="flex flex-wrap gap-2">
                {active.map(([key, { label, versionKey }]) => {
                  const version = versionKey ? formData.services[versionKey] : null;
                  return (
                    <span key={key} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                      {label}
                      {version && <span className="opacity-70">v{version}</span>}
                    </span>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Document Root (if custom) */}
        {formData.documentRoot && (
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Document Root
            </h3>
            <p className="text-gray-900 dark:text-white font-mono text-sm bg-gray-100 dark:bg-gray-800 p-2 rounded">
              {formData.documentRoot}
            </p>
          </div>
        )}

        {/* Fresh Install Notice */}
        {formData.installFresh && (formData.type === 'laravel' || formData.type === 'wordpress' || formData.type === 'symfony') && (
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
            <div className="flex items-center gap-2">
              <span className="text-xl">📦</span>
              <div>
                <h3 className="font-medium text-blue-900 dark:text-blue-100">
                  Fresh {formData.type === 'laravel' ? 'Laravel' : formData.type === 'symfony' ? 'Symfony' : 'WordPress'} Installation
                </h3>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  {formData.type === 'laravel'
                    ? `Will run "composer create-project" and generate app key${formData.services.nodejs ? ', then "npm install"' : ''} to set up a complete Laravel application.`
                    : formData.type === 'symfony'
                      ? 'Will run "composer create-project symfony/skeleton" and install webapp dependencies.'
                      : 'Will run "composer create-project johnpbloch/wordpress" and configure wp-config.php.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CreateProject;
