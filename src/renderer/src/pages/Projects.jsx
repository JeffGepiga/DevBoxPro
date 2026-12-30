import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useModal } from '../context/ModalContext';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Play,
  Square,
  Trash2,
  ExternalLink,
  Folder,
  MoreVertical,
  Code,
  Filter,
  RefreshCw,
  FolderSearch,
  FolderPlus,
  FolderOutput,
  Download,
  X,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  LayoutGrid,
  List,
  Database,
  Server,
  Mail,
  Cpu,
  Globe,
  GripVertical,
  Shield,
} from 'lucide-react';
import clsx from 'clsx';
import ImportProjectModal from '../components/ImportProjectModal';
import PageLoader from '../components/PageLoader';
import { formatPhpRuntimeLabel } from '../utils/phpRuntime';

const VIEW_MODE_KEY = 'devbox_projects_view_mode';

function ServiceBadges({ project, compact = false }) {
  const badges = [];
  const formatBadgeLabel = (label, version) => (version ? `${label} ${version}` : label);

  // Web server
  const wsLabel = project.webServer === 'none'
    ? 'Direct'
    : project.webServer === 'apache'
      ? 'Apache'
      : 'Nginx';
  const webServerBadgeLabel = project.webServer === 'none'
    ? `Direct :${project.appPort || project.nodePort || 8080}`
    : formatBadgeLabel(wsLabel, project.webServerVersion);
  badges.push(
    <span
      key="ws"
      className={clsx(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
        compact ? 'text-[10px]' : 'text-xs',
        'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
      )}
      title={webServerBadgeLabel}
    >
      <Globe className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      {webServerBadgeLabel}
    </span>
  );

  if (project.services?.mysql) {
    const mysqlBadgeLabel = formatBadgeLabel('MySQL', project.services.mysqlVersion);
    badges.push(
      <span
        key="mysql"
        className={clsx(
          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
          compact ? 'text-[10px]' : 'text-xs',
          'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
        )}
        title={mysqlBadgeLabel}
      >
        <Database className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        {mysqlBadgeLabel}
      </span>
    );
  }

  if (project.services?.mariadb) {
    const mariadbBadgeLabel = formatBadgeLabel('MariaDB', project.services.mariadbVersion);
    badges.push(
      <span
        key="mariadb"
        className={clsx(
          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
          compact ? 'text-[10px]' : 'text-xs',
          'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
        )}
        title={mariadbBadgeLabel}
      >
        <Database className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        {mariadbBadgeLabel}
      </span>
    );
  }

  if (project.services?.redis) {
    const redisBadgeLabel = formatBadgeLabel('Redis', project.services.redisVersion);
    badges.push(
      <span
        key="redis"
        className={clsx(
          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
          compact ? 'text-[10px]' : 'text-xs',
          'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
        )}
        title={redisBadgeLabel}
      >
        <Server className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        {redisBadgeLabel}
      </span>
    );
  }

  if (project.services?.mailpit) {
    badges.push(
      <span
        key="mailpit"
        className={clsx(
          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
          compact ? 'text-[10px]' : 'text-xs',
          'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
        )}
        title="Mailpit"
      >
        <Mail className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        Mailpit
      </span>
    );
  }

  if (project.services?.nodejs) {
    const nodeJsBadgeLabel = formatBadgeLabel('Node.js', project.services.nodejsVersion);
    badges.push(
      <span
        key="nodejs"
        className={clsx(
          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium',
          compact ? 'text-[10px]' : 'text-xs',
          'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
        )}
        title={nodeJsBadgeLabel}
      >
        <Cpu className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        {nodeJsBadgeLabel}
      </span>
    );
  }

  return <div className="flex flex-wrap gap-1">{badges}</div>;
}

function ReorderHandle({
  isDraggable,
  label,
  variant = 'card',
  className = '',
  onDragStart,
  onDragEnd,
}) {
  const isCardVariant = variant === 'card';

  return (
    <div
      draggable={isDraggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={isCardVariant ? { clipPath: 'polygon(0 0, 100% 0, 0 100%)' } : undefined}
      className={clsx(
        'inline-flex items-center justify-center transition-all duration-200 select-none relative overflow-hidden',
        isDraggable
          ? 'cursor-grab active:cursor-grabbing text-gray-300 hover:text-primary-500 dark:text-gray-600 dark:hover:text-primary-400'
          : 'cursor-not-allowed text-gray-200 dark:text-gray-700',
        isCardVariant
          ? 'rounded-none bg-gray-100/95 dark:bg-gray-800/95 hover:bg-primary-50 dark:hover:bg-primary-900/30'
          : 'rounded-none rounded-r-md bg-transparent hover:bg-gray-100 dark:hover:bg-gray-800/80',
        className
      )}
      title={isDraggable ? label : 'Clear search and filters to reorder projects'}
      aria-label={label}
    >
      <GripVertical
        className={clsx(
          'pointer-events-none',
          isCardVariant ? 'absolute top-0.5 left-0.5 w-2.5 h-2.5' : 'w-3.5 h-3.5'
        )}
      />
    </div>
  );
}

function Projects() {
  const { projects, loading, startProject, stopProject, deleteProject, refreshProjects, settings, reorderProjects } = useApp();

  const { showAlert } = useModal();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem(VIEW_MODE_KEY) || 'card');
  const [discoveredProjects, setDiscoveredProjects] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [showDiscovered, setShowDiscovered] = useState(true);
  const [importModal, setImportModal] = useState({ open: false, project: null });
  const [deleteModal, setDeleteModal] = useState({ open: false, project: null });
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [moveModal, setMoveModal] = useState({ open: false, project: null });
  const [isMoving, setIsMoving] = useState(false);
  const [rootCATrusted, setRootCATrusted] = useState(true);
  const [sslBannerDismissed, setSslBannerDismissed] = useState(
    () => sessionStorage.getItem('devbox_ssl_banner_dismissed') === '1'
  );
  const [trustingCA, setTrustingCA] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkRootCATrust = async () => {
      try {
        const result = await window.devbox?.ssl?.isRootCATrusted?.();
        if (mounted && result && typeof result.trusted === 'boolean') {
          setRootCATrusted(result.trusted);
        }
      } catch {
        // Ignore check errors
      }
    };
    checkRootCATrust();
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
        await showAlert({
          title: 'Root CA Trusted',
          message: 'DevBox Pro Root CA is now trusted. Restart your browser if HTTPS warnings still appear.',
          type: 'success',
        });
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

  const handleDismissSslBanner = () => {
    setSslBannerDismissed(true);
    sessionStorage.setItem('devbox_ssl_banner_dismissed', '1');
  };

  const [draggedItemId, setDraggedItemId] = useState(null);
  const [dragOverItemId, setDragOverItemId] = useState(null);

  const isDraggable = searchQuery === '' && filterType === 'all' && filterStatus === 'all';

  const handleDragStart = (e, id) => {
    if (!isDraggable) return;
    setDraggedItemId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnter = (e, id) => {
    if (!isDraggable || id === draggedItemId) return;
    setDragOverItemId(id);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e, targetId) => {
    e.preventDefault();
    if (!isDraggable || !draggedItemId || !targetId || draggedItemId === targetId) {
      setDraggedItemId(null);
      setDragOverItemId(null);
      return;
    }

    const draggedIndex = filteredProjects.findIndex(p => p.id === draggedItemId);
    const targetIndex = filteredProjects.findIndex(p => p.id === targetId);

    if (draggedIndex !== -1 && targetIndex !== -1) {
      const newProjects = [...filteredProjects];
      const [removed] = newProjects.splice(draggedIndex, 1);
      newProjects.splice(targetIndex, 0, removed);

      await reorderProjects(newProjects.map(p => p.id), newProjects);
    }

    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  const handleDragEnd = () => {
    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem(VIEW_MODE_KEY, mode);
  };

  const filteredProjects = projects.filter((project) => {
    const matchesSearch = project.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || project.type === filterType;
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'running' && project.isRunning) ||
      (filterStatus === 'stopped' && !project.isRunning);

    return matchesSearch && matchesType && matchesStatus;
  });

  const handleDeleteClick = (project) => {
    const isProduction = project?.deploymentMode === 'production' ||
      (project?.deploymentMode !== 'local' && settings?.deploymentMode === 'production');
    if (isProduction) return;
    setDeleteModal({ open: true, project });
    setDeleteConfirmText('');
    setDeleteFiles(false);
  };

  const handleDeleteConfirm = async () => {
    if (deleteConfirmText !== 'delete' || !deleteModal.project) return;

    setIsDeleting(true);
    try {
      await deleteProject(deleteModal.project.id, deleteFiles);
      setDeleteModal({ open: false, project: null });
      setDeleteConfirmText('');
      setDeleteFiles(false);
    } catch (error) {
      // Failed to delete project
      await showAlert({ title: 'Error', message: 'Failed to delete project: ' + error.message, type: 'error' });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteModal({ open: false, project: null });
    setDeleteConfirmText('');
    setDeleteFiles(false);
  };

  const handleMoveClick = (project) => {
    setMoveModal({ open: true, project });
  };

  const handleMoveConfirm = async () => {
    if (!moveModal.project) return;

    try {
      // Open folder picker dialog
      const newFolderPath = await window.devbox?.system.selectDirectory();
      if (!newFolderPath) {
        return; // User cancelled
      }

      // The new path should be the selected folder + project folder name
      const projectFolderName = moveModal.project.path.split(/[\\/]/).pop();
      const newPath = `${newFolderPath}${newFolderPath.endsWith('\\') || newFolderPath.endsWith('/') ? '' : '\\'}${projectFolderName}`;

      setIsMoving(true);

      await window.devbox?.projects.move(moveModal.project.id, newPath);

      setMoveModal({ open: false, project: null });
      refreshProjects?.();

      await showAlert({
        title: 'Project Moved',
        message: `Project "${moveModal.project.name}" has been moved to:\n${newPath}`,
        type: 'success'
      });
    } catch (error) {
      await showAlert({
        title: 'Error',
        message: 'Failed to move project: ' + error.message,
        type: 'error'
      });
    } finally {
      setIsMoving(false);
    }
  };

  const handleMoveCancel = () => {
    setMoveModal({ open: false, project: null });
  };

  const handleScanProjects = async () => {
    setIsScanning(true);
    try {
      const discovered = await window.devbox?.projects.scanUnregistered();
      setDiscoveredProjects(discovered || []);
      if (discovered?.length > 0) {
        setShowDiscovered(true);
      }
    } catch (error) {
      // Failed to scan for projects
    } finally {
      setIsScanning(false);
    }
  };

  const handleImportFolder = async () => {
    try {
      // Open folder picker dialog
      const folderPath = await window.devbox?.system.selectDirectory();
      if (!folderPath) return; // User cancelled

      // Check if project is already registered
      const existingProject = projects.find(p => p.path === folderPath);
      if (existingProject) {
        await showAlert({ title: 'Already Registered', message: `This folder is already registered as project "${existingProject.name}"`, type: 'warning' });
        return;
      }

      // Detect project type from folder contents
      const projectInfo = await window.devbox?.projects.detectType(folderPath);

      // Open import modal with detected info
      setImportModal({
        open: true,
        project: projectInfo || {
          name: folderPath.split(/[\\/]/).pop(),
          path: folderPath,
          type: 'custom'
        }
      });
    } catch (error) {
      // Failed to import folder
      console.error('Failed to import folder:', error);
    }
  };

  const handleImportProject = async (config) => {
    try {
      await window.devbox?.projects.registerExisting(config);
      // Remove from discovered list
      setDiscoveredProjects((prev) => prev.filter((p) => p.path !== config.path));
      setImportModal({ open: false, project: null });
      // Refresh projects list
      refreshProjects?.();
    } catch (error) {
      await showAlert({
        title: error?.message?.includes('already registered') ? 'Already Registered' : 'Import Failed',
        message: error?.message || 'Failed to import project.',
        type: error?.message?.includes('already registered') ? 'warning' : 'error',
      });
    }
  };

  if (loading) {
    return <PageLoader label="Loading projects..." />;
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Projects</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Manage your development projects
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleImportFolder}
            className="btn-secondary"
            title="Import an existing project folder"
          >
            <FolderPlus className="w-4 h-4" />
            Import Project
          </button>
          <button
            onClick={handleScanProjects}
            disabled={isScanning}
            className="btn-secondary"
            title="Scan projects directory for unregistered projects"
          >
            {isScanning ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <FolderSearch className="w-4 h-4" />
            )}
            {isScanning ? 'Scanning...' : 'Scan for Projects'}
          </button>
          {/* View toggle */}
          <div className="flex items-center border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
            <button
              onClick={() => handleSetViewMode('card')}
              className={clsx(
                'p-2 transition-colors',
                viewMode === 'card'
                  ? 'bg-primary-600 text-white'
                  : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
              )}
              title="Card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleSetViewMode('table')}
              className={clsx(
                'p-2 transition-colors',
                viewMode === 'table'
                  ? 'bg-primary-600 text-white'
                  : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
              )}
              title="Table view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <Link to="/projects/new" className="btn-primary">
            <Plus className="w-4 h-4" />
            New Project
          </Link>
        </div>
      </div>

      {/* SSL Root CA Trust Banner */}
      {!rootCATrusted && !sslBannerDismissed && projects.some((p) => p.ssl) && (
        <div className="mb-6 card border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                Trust DevBox Pro Root CA for local HTTPS
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Trust the local Root CA certificate once so your HTTPS projects load without browser security warnings.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTrustRootCA}
              disabled={trustingCA}
              className="btn-primary text-xs py-1.5 px-3"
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
            <button
              type="button"
              onClick={handleDismissSslBanner}
              className="p-1 text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
              title="Dismiss for this session"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Discovered Projects Section */}
      {discoveredProjects.length > 0 && (
        <div className="mb-6">
          <div
            className="card border-2 border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/20"
          >
            <button
              onClick={() => setShowDiscovered(!showDiscovered)}
              className="w-full px-4 py-3 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <FolderSearch className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span className="font-medium text-amber-800 dark:text-amber-300">
                  Discovered Projects ({discoveredProjects.length})
                </span>
                <span className="text-sm text-amber-600 dark:text-amber-400">
                  Found in your projects directory
                </span>
              </div>
              {showDiscovered ? (
                <ChevronUp className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              ) : (
                <ChevronDown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              )}
            </button>

            {showDiscovered && (
              <div className="px-4 pb-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {discoveredProjects.map((project) => (
                    <DiscoveredProjectCard
                      key={project.path}
                      project={project}
                      onImport={() => setImportModal({ open: true, project })}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="card p-4 mb-6">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-10"
            />
          </div>

          {/* Type filter */}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="select w-40"
          >
            <option value="all">All Types</option>
            <option value="laravel">Laravel</option>
            <option value="symfony">Symfony</option>
            <option value="wordpress">WordPress</option>
            <option value="nodejs">Node.js</option>
            <option value="python">Python</option>
            <option value="go">Go</option>
            <option value="rust">Rust</option>
            <option value="custom">Custom PHP</option>
          </select>

          {/* Status filter */}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="select w-40"
          >
            <option value="all">All Status</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
          </select>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 text-xs">
          <p className="text-gray-500 dark:text-gray-400">
            {isDraggable
              ? 'Drag projects using the subtle left-edge handle to reorder them.'
              : 'Reordering is available when search and filters are cleared.'}
          </p>
          <span className="text-gray-400 dark:text-gray-500">
            Similar to mail-style list reordering
          </span>
        </div>
      </div>

      {/* Projects Grid / Table */}
      {filteredProjects.length > 0 ? (
        viewMode === 'card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onStart={() => startProject(project.id)}
                onStop={() => stopProject(project.id)}
                onDelete={() => handleDeleteClick(project)}
                onMove={() => handleMoveClick(project)}
                defaultEditor={settings?.settings?.defaultEditor}
                isDraggable={isDraggable}
                isDragged={draggedItemId === project.id}
                isDragOver={dragOverItemId === project.id}
                onDragStart={(e) => handleDragStart(e, project.id)}
                onDragEnter={(e) => handleDragEnter(e, project.id)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, project.id)}
                onDragEnd={handleDragEnd}
              />
            ))}
          </div>
        ) : (
          <div className="card overflow-visible">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                  <th className="text-left pl-2 pr-3 py-3 font-medium text-gray-600 dark:text-gray-400 w-12"></th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Type</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Runtime</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Services</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Domain</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Status</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {filteredProjects.map((project) => (
                  <ProjectTableRow
                    key={project.id}
                    project={project}
                    onStart={() => startProject(project.id)}
                    onStop={() => stopProject(project.id)}
                    onDelete={() => handleDeleteClick(project)}
                    onMove={() => handleMoveClick(project)}
                    defaultEditor={settings?.settings?.defaultEditor}
                    isDraggable={isDraggable}
                    isDragged={draggedItemId === project.id}
                    isDragOver={dragOverItemId === project.id}
                    onDragStart={(e) => handleDragStart(e, project.id)}
                    onDragEnter={(e) => handleDragEnter(e, project.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, project.id)}
                    onDragEnd={handleDragEnd}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="card p-12 text-center">
          <Folder className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            {projects.length === 0 ? 'No projects yet' : 'No projects match your filters'}
          </h3>
          <p className="text-gray-500 dark:text-gray-400 mb-6">
            {projects.length === 0
              ? 'Create your first project to get started'
              : 'Try adjusting your search or filters'}
          </p>
          {projects.length === 0 && (
            <Link to="/projects/new" className="btn-primary">
              <Plus className="w-4 h-4" />
              Create Project
            </Link>
          )}
        </div>
      )}

      {/* Import Project Modal */}
      {importModal.open && importModal.project && (
        <ImportProjectModal
          project={importModal.project}
          onClose={() => setImportModal({ open: false, project: null })}
          onImport={handleImportProject}
        />
      )}

      {/* Delete Project Modal */}
      {deleteModal.open && deleteModal.project && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full mx-4 overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Delete Project
              </h3>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                Are you sure you want to delete <strong className="text-gray-900 dark:text-white">{deleteModal.project.name}</strong>?
              </p>

              {/* Delete files option */}
              <label className="flex items-start gap-3 p-3 mb-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteFiles}
                  onChange={(e) => setDeleteFiles(e.target.checked)}
                  className="mt-0.5 rounded border-red-300 text-red-600 focus:ring-red-500"
                />
                <div>
                  <p className="font-medium text-red-700 dark:text-red-400">
                    Also delete project files
                  </p>
                  <p className="text-xs text-red-600 dark:text-red-500 mt-1">
                    ⚠️ This will permanently delete all files in the project folder!
                  </p>
                </div>
              </label>

              {/* Confirmation input */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Type <span className="font-mono bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">delete</span> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toLowerCase())}
                  placeholder="delete"
                  className="input w-full"
                  autoFocus
                />
              </div>
            </div>

            {/* Actions */}
            <div className="px-6 py-4 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
              <button
                onClick={handleDeleteCancel}
                className="btn-secondary"
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleteConfirmText !== 'delete' || isDeleting}
                className={clsx(
                  'btn-danger',
                  deleteConfirmText !== 'delete' && 'opacity-50 cursor-not-allowed'
                )}
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    {deleteFiles ? 'Delete Project & Files' : 'Delete Project'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Project Modal */}
      {moveModal.open && moveModal.project && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full mx-4 overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <FolderOutput className="w-5 h-5 text-primary-500" />
                Move Project
              </h3>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                Move <strong className="text-gray-900 dark:text-white">{moveModal.project.name}</strong> to a different location?
              </p>

              <div className="p-3 mb-4 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-lg">
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Current location:</p>
                <p className="text-sm font-mono text-gray-700 dark:text-gray-300 break-all">
                  {moveModal.project.path}
                </p>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  ⚠️ All project files will be moved to the new location. The project will be stopped during the move if it's running.
                </p>
              </div>

              {moveModal.project.type === 'laravel' && (
                <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                  <p className="text-sm text-blue-700 dark:text-blue-400">
                    💡 <strong>Laravel Note:</strong> After moving, run <code className="px-1 py-0.5 bg-blue-100 dark:bg-blue-800 rounded">composer dump-autoload</code> to update autoload paths.
                  </p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="px-6 py-4 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
              <button
                onClick={handleMoveCancel}
                className="btn-secondary"
                disabled={isMoving}
              >
                Cancel
              </button>
              <button
                onClick={handleMoveConfirm}
                disabled={isMoving}
                className="btn-primary"
              >
                {isMoving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Moving...
                  </>
                ) : (
                  <>
                    <FolderOutput className="w-4 h-4" />
                    Choose Destination
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DiscoveredProjectCard({ project, onImport }) {
  const typeColors = {
    laravel: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    symfony: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    wordpress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    nodejs: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    python: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    go: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300',
    rust: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    custom: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-4 border border-amber-200 dark:border-amber-700">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Folder className="w-5 h-5 text-amber-500" />
          <span className="font-medium text-gray-900 dark:text-white">{project.name}</span>
        </div>
        <span className={clsx('badge text-xs', typeColors[project.type])}>
          {project.type}
        </span>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 truncate mb-3" title={project.path}>
        {project.path}
      </p>
      <button
        onClick={onImport}
        className="w-full btn-sm bg-amber-500 hover:bg-amber-600 text-white"
      >
        <Download className="w-4 h-4" />
        Import Project
      </button>
    </div>
  );
}

function ProjectCard({ project, onStart, onStop, onDelete, onMove, defaultEditor, isDraggable, isDragged, isDragOver, onDragStart, onDragEnter, onDragOver, onDrop, onDragEnd }) {
  const { projectLoadingStates, setProjectLoading, settings } = useApp();
  const isProduction = project?.deploymentMode === 'production' ||
    (project?.deploymentMode !== 'local' && settings?.deploymentMode === 'production');
  const loadingState = projectLoadingStates[project.id];
  const isStarting = loadingState === 'starting';
  const isStopping = loadingState === 'stopping';

  const [showMenu, setShowMenu] = useState(false);
  const [error, setError] = useState(null);
  const [isHovered, setIsHovered] = useState(false);

  const handleStart = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    setProjectLoading(project.id, 'starting');
    setError(null);
    try {
      const result = await onStart();
      if (result && !result.success) {
        setError(result.error || 'Failed to start project');
      }
    } catch (err) {
      setError(err.message || 'Failed to start project');
    } finally {
      setProjectLoading(project.id, null);
    }
  };

  const handleStop = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    setProjectLoading(project.id, 'stopping');
    setError(null);
    try {
      const result = await onStop();
      if (result && !result.success) {
        setError(result.error || 'Failed to stop project');
      }
    } catch (err) {
      setError(err.message || 'Failed to stop project');
    } finally {
      setProjectLoading(project.id, null);
    }
  };

  const handleMenuClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setShowMenu(!showMenu);
  };

  const typeColors = {
    laravel: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    symfony: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    wordpress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    nodejs: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    python: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    go: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300',
    rust: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    custom: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  };

  return (
    <Link
      to={`/projects/${project.id}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={clsx(
        'card group overflow-hidden flex flex-col transition-all duration-200 relative',
        'cursor-pointer',
        'hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-600',
        'hover:scale-[1.02] active:scale-[0.99]',
        isHovered && !isDragged && !isDragOver && 'ring-2 ring-primary-200 dark:ring-primary-700',
        isDragged && 'opacity-40 scale-95 ring-2 ring-primary-500 ring-offset-2',
        isDragOver && 'ring-2 ring-blue-500 border-blue-500 shadow-xl z-20 scale-[1.02] bg-blue-50/50 dark:bg-blue-900/10'
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setShowMenu(false);
      }}
    >
      <ReorderHandle
        isDraggable={isDraggable}
        label={`Reorder ${project.name}`}
        variant="card"
        className={clsx(
          'absolute left-0 top-0 h-5 w-5 z-20 opacity-0 pointer-events-none',
          'group-hover:opacity-100 group-hover:pointer-events-auto',
          isDragged || isDragOver ? 'opacity-100 pointer-events-auto' : ''
        )}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      />
      <div className="px-6 pt-2 pb-6 flex-1">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-start gap-3 min-w-0 pl-3">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <div className={project.isRunning ? 'status-running' : 'status-stopped'} />
                <span className="text-lg font-semibold text-gray-900 dark:text-white truncate">
                  {project.name}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* View Details indicator on hover */}
            <span className={clsx(
              'text-xs text-primary-500 dark:text-primary-400 flex items-center gap-1 transition-opacity duration-200',
              isHovered ? 'opacity-100' : 'opacity-0'
            )}>
              View Details
              <ChevronRight className="w-3 h-3" />
            </span>
            <div className="relative">
              <button
                onClick={handleMenuClick}
                className="btn-ghost btn-icon"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {showMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-10">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      window.devbox?.projects.openFolder(project.id);
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                  >
                    <Folder className="w-4 h-4" />
                    Open Folder
                  </button>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setShowMenu(false);
                      onMove();
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                  >
                    <FolderOutput className="w-4 h-4" />
                    Move Project
                  </button>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setError(null);
                      try {
                        await window.devbox?.projects.openInEditor(project.id, defaultEditor || 'vscode');
                      } catch (err) {
                        setError(err.message || 'Failed to open in editor');
                      }
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                  >
                    <Code className="w-4 h-4" />
                    Open in Editor
                  </button>
                  {!isProduction && (
                    <>
                      <hr className="my-1 border-gray-200 dark:border-gray-700" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          onDelete();
                          setShowMenu(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Info */}
        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2">
            <span className={clsx('badge', typeColors[project.type])}>
              {project.type}
            </span>
            <span className="badge badge-neutral">
              {project.type === 'nodejs'
                ? `Node.js v${project.services?.nodejsVersion || project.nodeVersion || '?'}${project.nodeFramework ? ` (${{
                  express: 'Express', fastify: 'Fastify', nestjs: 'NestJS', nextjs: 'Next.js',
                  nuxtjs: 'Nuxt.js', koa: 'Koa', hapi: 'Hapi', adonisjs: 'AdonisJS',
                  remix: 'Remix', sveltekit: 'SvelteKit', strapi: 'Strapi', elysia: 'Elysia',
                }[project.nodeFramework] || project.nodeFramework})` : ''}`
                : project.type === 'python'
                  ? `Python v${project.services?.pythonVersion || '3.13'}${project.pythonFramework ? ` (${{ django: 'Django', fastapi: 'FastAPI', flask: 'Flask' }[project.pythonFramework] || project.pythonFramework})` : ''}`
                  : project.type === 'go'
                    ? `Go v${project.services?.goVersion || '1.27'}${project.goFramework && project.goFramework !== 'nethttp' ? ` (${project.goFramework})` : ''}`
                    : project.type === 'rust'
                      ? `Rust v${project.services?.rustVersion || '1.101'}${project.rustFramework && project.rustFramework !== 'std' ? ` (${project.rustFramework})` : ''}`
                      : project.phpVersion ? formatPhpRuntimeLabel(project.phpVersion) : 'No runtime'}
            </span>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400 truncate" title={project.path}>
            {project.path}
          </p>
          {project.domains && project.domains.length > 0 && (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {project.domains[0]}
            </p>
          )}
          <ServiceBadges project={project} compact />
        </div>

        {/* Port & URL */}
        {project.isRunning && (
          <div className="mb-4 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
            <p className="text-sm text-green-700 dark:text-green-400">
              Backend port <strong>{project.port}</strong>
            </p>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
            <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="px-6 py-4 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {project.isRunning ? (
            <button
              onClick={handleStop}
              disabled={isStopping}
              className="btn-secondary btn-sm"
            >
              {isStopping ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Square className="w-4 h-4" />
              )}
              {isStopping ? 'Stopping...' : 'Stop'}
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={isStarting}
              className="btn-success btn-sm"
            >
              {isStarting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {isStarting ? 'Starting...' : 'Start'}
            </button>
          )}
        </div>
        {project.isRunning && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              window.devbox?.projects.openInBrowser(project.id);
            }}
            className="btn-ghost btn-sm"
          >
            <ExternalLink className="w-4 h-4" />
            Open
          </button>
        )}
      </div>
    </Link>
  );
}

function ProjectTableRow({ project, onStart, onStop, onDelete, onMove, defaultEditor, isDraggable, isDragged, isDragOver, onDragStart, onDragEnter, onDragOver, onDrop, onDragEnd }) {
  const { projectLoadingStates, setProjectLoading, settings } = useApp();
  const isProduction = project?.deploymentMode === 'production' ||
    (project?.deploymentMode !== 'local' && settings?.deploymentMode === 'production');
  const loadingState = projectLoadingStates[project.id];
  const isStarting = loadingState === 'starting';
  const isStopping = loadingState === 'stopping';
  const [showMenu, setShowMenu] = useState(false);
  const [error, setError] = useState(null);

  const handleStart = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    setProjectLoading(project.id, 'starting');
    setError(null);
    try {
      const result = await onStart();
      if (result && !result.success) setError(result.error || 'Failed to start project');
    } catch (err) {
      setError(err.message || 'Failed to start project');
    } finally {
      setProjectLoading(project.id, null);
    }
  };

  const handleStop = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    setProjectLoading(project.id, 'stopping');
    setError(null);
    try {
      const result = await onStop();
      if (result && !result.success) setError(result.error || 'Failed to stop project');
    } catch (err) {
      setError(err.message || 'Failed to stop project');
    } finally {
      setProjectLoading(project.id, null);
    }
  };

  const typeColors = {
    laravel: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    symfony: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    wordpress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    nodejs: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    python: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    go: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300',
    rust: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    custom: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  };

  return (
    <tr
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={clsx(
        "group hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors",
        isDragged && 'opacity-40 bg-gray-100 dark:bg-gray-800',
        isDragOver && 'bg-blue-50/50 dark:bg-blue-900/20 outline outline-2 outline-blue-500 outline-offset-[-2px]'
      )}
    >
      <td className="pl-1 pr-3 py-3 align-middle">
        <div className="flex items-center gap-2">
          <ReorderHandle
            isDraggable={isDraggable}
            label={`Reorder ${project.name}`}
            variant="table"
            className="h-9 w-5 -ml-1"
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
          <div className={project.isRunning ? 'status-running' : 'status-stopped'} />
        </div>
      </td>

      {/* Name */}
      <td className="px-4 py-3">
        <Link
          to={`/projects/${project.id}`}
          className="font-medium text-gray-900 dark:text-white hover:text-primary-600 dark:hover:text-primary-400 flex items-center gap-1 group/link"
        >
          {project.name}
          <ChevronRight className="w-3 h-3 opacity-0 group-hover/link:opacity-100 transition-opacity" />
        </Link>
        {error && <p className="text-xs text-red-500 mt-0.5">{error}</p>}
      </td>

      {/* Type */}
      <td className="px-4 py-3">
        <span className={clsx('badge text-xs', typeColors[project.type])}>{project.type}</span>
      </td>

      {/* Runtime version */}
      <td className="px-4 py-3">
        <span className="badge badge-neutral text-xs">
          {project.type === 'nodejs'
            ? `Node.js v${project.services?.nodejsVersion || project.nodeVersion || '?'}${project.nodeFramework ? ` (${{
              express: 'Express', fastify: 'Fastify', nestjs: 'NestJS', nextjs: 'Next.js',
              nuxtjs: 'Nuxt.js', koa: 'Koa', hapi: 'Hapi', adonisjs: 'AdonisJS',
              remix: 'Remix', sveltekit: 'SvelteKit', strapi: 'Strapi', elysia: 'Elysia',
            }[project.nodeFramework] || project.nodeFramework})` : ''}`
            : project.type === 'python'
              ? `Python v${project.services?.pythonVersion || '3.13'}${project.pythonFramework ? ` (${{ django: 'Django', fastapi: 'FastAPI', flask: 'Flask' }[project.pythonFramework] || project.pythonFramework})` : ''}`
              : project.type === 'go'
                ? `Go v${project.services?.goVersion || '1.27'}`
                : project.type === 'rust'
                  ? `Rust v${project.services?.rustVersion || '1.101'}`
                  : project.phpVersion ? formatPhpRuntimeLabel(project.phpVersion) : '—'}
        </span>
      </td>

      {/* Services */}
      <td className="px-4 py-3">
        <ServiceBadges project={project} compact />
      </td>

      {/* Domain */}
      <td className="px-4 py-3">
        {project.domains?.[0] ? (
          <span className="text-gray-600 dark:text-gray-300 text-xs font-mono">{project.domains[0]}</span>
        ) : (
          <span className="text-gray-400 dark:text-gray-600 text-xs">—</span>
        )}
      </td>

      {/* Status */}
      <td className="px-4 py-3">
        {project.isRunning ? (
          <span className="inline-flex items-center gap-1 text-xs text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-2 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            Running {project.port ? `(backend ${project.port})` : ''}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
            Stopped
          </span>
        )}
      </td>

      {/* Actions */}
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          {project.isRunning ? (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); e.preventDefault(); window.devbox?.projects.openInBrowser(project.id); }}
                className="btn-ghost btn-icon btn-sm"
                title="Open in browser"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleStop}
                disabled={isStopping}
                className="btn-secondary btn-sm"
                title="Stop"
              >
                {isStopping ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
                {isStopping ? 'Stopping…' : 'Stop'}
              </button>
            </>
          ) : (
            <button
              onClick={handleStart}
              disabled={isStarting}
              className="btn-success btn-sm"
              title="Start"
            >
              {isStarting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {isStarting ? 'Starting…' : 'Start'}
            </button>
          )}

          {/* More menu */}
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); e.preventDefault(); setShowMenu(!showMenu); }}
              className="btn-ghost btn-icon btn-sm"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
            {showMenu && (
              <div
                className="absolute right-0 mt-1 w-44 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50"
                onMouseLeave={() => setShowMenu(false)}
              >
                <button
                  onClick={(e) => { e.stopPropagation(); e.preventDefault(); window.devbox?.projects.openFolder(project.id); setShowMenu(false); }}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                >
                  <Folder className="w-4 h-4" /> Open Folder
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); e.preventDefault(); setShowMenu(false); onMove(); }}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                >
                  <FolderOutput className="w-4 h-4" /> Move Project
                </button>
                <button
                  onClick={async (e) => { e.stopPropagation(); e.preventDefault(); setError(null); try { await window.devbox?.projects.openInEditor(project.id, defaultEditor || 'vscode'); } catch (err) { setError(err.message || 'Failed to open in editor'); } setShowMenu(false); }}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                >
                  <Code className="w-4 h-4" /> Open in Editor
                </button>
                {!isProduction && (
                  <>
                    <hr className="my-1 border-gray-200 dark:border-gray-700" />
                    <button
                      onClick={(e) => { e.stopPropagation(); e.preventDefault(); onDelete(); setShowMenu(false); }}
                      className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" /> Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}

export default Projects;
