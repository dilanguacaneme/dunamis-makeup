import React, { Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import { inventoryApi, ApiError } from './services/api';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { PaginationControls } from './components/PaginationControls';
import type {
  Producto,
  ProductoInput,
  FacturaInput,
  Factura,
  Marca,
  MarcaInput,
  Categoria,
  CategoriaInput,
  FilterCategory,
  FilterStock,
  ViewMode,
  ActiveTab,
  Usuario,
  ToastMessage,
} from './types';
import { Sidebar } from './components/Sidebar';
import { MobileHeader } from './components/MobileHeader';
import { DesktopTopBar } from './components/DesktopTopBar';
import { InventoryStatusBar } from './components/InventoryStatusBar';
import { ProductToolbar } from './components/ProductToolbar';
import { ProductTable } from './components/ProductTable';
import { ProductGrid } from './components/ProductGrid';
import { LowStockDrawer } from './components/LowStockDrawer';
import { LoginScreen } from './components/LoginScreen';
import { TableSkeleton, EmptyState, ErrorBanner, DeleteConfirmModal, DemoNoticeBanner } from './components/StateViews';
import { ToastContainer } from './components/ToastContainer';
import { DEMO_ADMIN_USER, DEMO_SELLER_USER, demoStore } from './services/demoData';
import { Sparkles } from 'lucide-react';
import './styles/theme.css';

const ITEMS_PER_PAGE = 24;

const InvoiceHistoryView = React.lazy(() =>
  import('./components/InvoiceHistoryView').then((m) => ({ default: m.InvoiceHistoryView }))
);
const MonthlySalesView = React.lazy(() =>
  import('./components/MonthlySalesView').then((m) => ({ default: m.MonthlySalesView }))
);
const BrandManagementView = React.lazy(() =>
  import('./components/BrandManagementView').then((m) => ({ default: m.BrandManagementView }))
);
const CategoryManagementView = React.lazy(() =>
  import('./components/CategoryManagementView').then((m) => ({ default: m.CategoryManagementView }))
);
const ProductModal = React.lazy(() =>
  import('./components/ProductModal').then((m) => ({ default: m.ProductModal }))
);
const QuickSaleModal = React.lazy(() =>
  import('./components/QuickSaleModal').then((m) => ({ default: m.QuickSaleModal }))
);
const InvoiceDetailModal = React.lazy(() =>
  import('./components/InvoiceDetailModal').then((m) => ({ default: m.InvoiceDetailModal }))
);
const BrandManagementModal = React.lazy(() =>
  import('./components/BrandManagementModal').then((m) => ({ default: m.BrandManagementModal }))
);
const CategoryManagementModal = React.lazy(() =>
  import('./components/CategoryManagementModal').then((m) => ({ default: m.CategoryManagementModal }))
);

export const App: React.FC = () => {
  // Authentication & Session State
  const [user, setUser] = useState<Usuario | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [isDemo, setIsDemo] = useState<boolean>(() => {
    return sessionStorage.getItem('dunamis_mode') === 'demo';
  });

  // Navigation tab
  const [activeTab, setActiveTab] = useState<ActiveTab>('inventory');

  // Mobile drawer state
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Inventory Data State
  const [products, setProducts] = useState<Producto[]>([]);
  const [totalInventory, setTotalInventory] = useState<number>(0);
  const [lowStockProducts, setLowStockProducts] = useState<Producto[]>([]);
  const [brands, setBrands] = useState<Marca[]>([]);
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [invoices, setInvoices] = useState<Factura[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & UI Mode
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<number | 'TODAS'>('TODAS');
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('TODAS');
  const [selectedStockFilter, setSelectedStockFilter] = useState<FilterStock>('TODOS');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [updatingStockId, setUpdatingStockId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 220);

  // Modals & Panels
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Producto | null>(null);
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [isLowStockDrawerOpen, setIsLowStockDrawerOpen] = useState(false);
  const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<Producto | null>(null);
  const [viewingInvoiceId, setViewingInvoiceId] = useState<number | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: 'success' | 'error' | 'info', title: string, message: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const isAdmin = user?.role === 'ADMIN';
  const [showInactiveProducts, setShowInactiveProducts] = useState(false);

  // Health check helper
  const refreshBackendHealth = useCallback(async () => {
    try {
      const health = await inventoryApi.checkBackendHealth();
      setBackendOnline(health.online);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  // Data Loading for authenticated dashboard
  const loadData = useCallback(async (currentDemoState: boolean, currentUser?: Usuario | null, incluirInactivosOverride?: boolean) => {
    const activeUser = currentUser !== undefined ? currentUser : user;
    if (!activeUser) {
      return;
    }

    const wantInactivos = activeUser.role === 'ADMIN'
      ? (incluirInactivosOverride !== undefined ? incluirInactivosOverride : showInactiveProducts)
      : false;

    setIsLoading(true);
    setError(null);

    try {
      if (!currentDemoState) {
        const health = await inventoryApi.checkBackendHealth();
        setBackendOnline(health.online);

        if (!health.online) {
          setError(
            'No se logró establecer conexión con el servidor. Puedes reintentar o activar el modo de demostración para explorar los datos locales.'
          );
          setIsLoading(false);
          return;
        }
      }

      // Fetch datasets in parallel
      const [prods, total, lowStock, brandsList, categoriesList, invoicesList] = await Promise.all([
        inventoryApi.getProducts(currentDemoState, wantInactivos),
        activeUser.role === 'ADMIN'
          ? inventoryApi.getTotalInventory(currentDemoState)
          : Promise.resolve(0),
        inventoryApi.getLowStockProducts(currentDemoState),
        inventoryApi.getBrands(currentDemoState),
        inventoryApi.getCategories(currentDemoState),
        inventoryApi.getInvoices(currentDemoState, activeUser.role, activeUser.username),
      ]);

      setProducts(prods);
      setTotalInventory(total);
      setLowStockProducts(lowStock);
      setBrands(brandsList);
      setCategories(categoriesList);
      setInvoices(invoicesList);

      if (!currentDemoState) {
        setBackendOnline(true);
      }
      setCurrentPage(1);
    } catch (err: any) {
      console.error('Error fetching data:', err);
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setError('Tu sesión ha expirado. Por favor inicia sesión nuevamente.');
      } else {
        setError(err.message || 'Error al comunicarse con el servidor.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [user, showInactiveProducts]);

  // Selective refresh for inventory mutations (avoids re-fetching health, brands, categories, and optionally invoices)
  const refreshInventorySlice = useCallback(async (
    currentDemoState: boolean,
    currentUser?: Usuario | null,
    incluirInactivosOverride?: boolean,
    includeInvoices = false
  ) => {
    const activeUser = currentUser !== undefined ? currentUser : user;
    if (!activeUser) {
      return;
    }

    const wantInactivos = activeUser.role === 'ADMIN'
      ? (incluirInactivosOverride !== undefined ? incluirInactivosOverride : showInactiveProducts)
      : false;

    setError(null);

    try {
      const [prods, total, lowStock, invoicesList] = await Promise.all([
        inventoryApi.getProducts(currentDemoState, wantInactivos),
        activeUser.role === 'ADMIN'
          ? inventoryApi.getTotalInventory(currentDemoState)
          : Promise.resolve(0),
        inventoryApi.getLowStockProducts(currentDemoState),
        includeInvoices
          ? inventoryApi.getInvoices(currentDemoState, activeUser.role, activeUser.username)
          : Promise.resolve(null),
      ]);

      setProducts(prods);
      setTotalInventory(total);
      setLowStockProducts(lowStock);
      if (invoicesList !== null) {
        setInvoices(invoicesList);
      }

      if (!currentDemoState) {
        setBackendOnline(true);
      }
    } catch (err: any) {
      console.error('Error refreshing inventory slice:', err);
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setError('Tu sesión ha expirado. Por favor inicia sesión nuevamente.');
      } else {
        setError(err.message || 'Error al comunicarse con el servidor.');
      }
    }
  }, [user, showInactiveProducts]);

  // Initial Authentication Gate Verification
  useEffect(() => {
    let isMounted = true;

    const checkInitialSession = async () => {
      setIsAuthChecking(true);
      // Clean legacy localStorage demo session keys so users are not trapped in demo mode
      localStorage.removeItem('dunamis_demo_active');
      localStorage.removeItem('dunamis_demo_user');
      localStorage.removeItem('dunamis_mode');

      try {
        const health = await inventoryApi.checkBackendHealth();
        if (isMounted) setBackendOnline(health.online);

        // Check if an existing Spring Security session is active
        const existingUser = await inventoryApi.getCurrentUser(false);
        if (existingUser && isMounted) {
          setUser(existingUser);
          const savedDemoMode = sessionStorage.getItem('dunamis_mode') === 'demo';
          setIsDemo(savedDemoMode);
          await loadData(savedDemoMode, existingUser);
        } else if (isMounted) {
          const savedDemoActive = sessionStorage.getItem('dunamis_demo_active') === 'true';
          if (savedDemoActive) {
            const savedUserStr = sessionStorage.getItem('dunamis_demo_user');
            let demoUser = DEMO_ADMIN_USER;
            if (savedUserStr) {
              try {
                demoUser = JSON.parse(savedUserStr);
              } catch {
                demoUser = DEMO_ADMIN_USER;
              }
            }
            setUser(demoUser);
            setIsDemo(true);
            await loadData(true, demoUser);
          } else {
            setUser(null);
          }
        }
      } catch {
        if (isMounted) {
          const savedDemoActive = sessionStorage.getItem('dunamis_demo_active') === 'true';
          if (savedDemoActive) {
            const savedUserStr = sessionStorage.getItem('dunamis_demo_user');
            let demoUser = DEMO_ADMIN_USER;
            if (savedUserStr) {
              try {
                demoUser = JSON.parse(savedUserStr);
              } catch {
                demoUser = DEMO_ADMIN_USER;
              }
            }
            setUser(demoUser);
            setIsDemo(true);
            await loadData(true, demoUser);
          } else {
            setUser(null);
          }
        }
      } finally {
        if (isMounted) setIsAuthChecking(false);
      }
    };

    void checkInitialSession();

    return () => {
      isMounted = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Demo Mode Switch
  const handleToggleDemo = () => {
    if (!user) return;
    const newDemoMode = !isDemo;
    setIsDemo(newDemoMode);
    sessionStorage.setItem('dunamis_mode', newDemoMode ? 'demo' : 'live');
    addToast(
      'info',
      newDemoMode ? 'Modo Demostración Activo' : 'Conectando con Backend',
      newDemoMode
        ? 'Utilizando catálogo local de pruebas con marcas y facturas precargadas.'
        : 'Conectando con el servidor...'
    );
    void loadData(newDemoMode, user);
  };

  // Demo Role Toggle helper (allows testing ADMIN vs VENDEDOR visibility locally)
  const handleToggleDemoRole = () => {
    if (!isDemo || !user) return;
    const nextUser = user.role === 'ADMIN' ? DEMO_SELLER_USER : DEMO_ADMIN_USER;
    setUser(nextUser);
    sessionStorage.setItem('dunamis_demo_user', JSON.stringify(nextUser));
    addToast(
      'info',
      'Rol de Demostración Cambiado',
      `Ahora estás navegando como ${nextUser.role === 'ADMIN' ? 'Administradora' : 'Vendedora'} (${nextUser.fullName}).`
    );
    void loadData(true, nextUser);
  };

  // Auth Handlers
  const handleLogin = async (username: string, pass: string) => {
    const loggedUser = await inventoryApi.login(username, pass, false);
    sessionStorage.removeItem('dunamis_demo_active');
    sessionStorage.removeItem('dunamis_demo_user');
    sessionStorage.setItem('dunamis_mode', 'live');
    localStorage.removeItem('dunamis_demo_active');
    localStorage.removeItem('dunamis_demo_user');
    localStorage.removeItem('dunamis_mode');
    setIsDemo(false);
    setUser(loggedUser);
    setBackendOnline(true);
    addToast(
      'success',
      'Sesión Iniciada',
      `Bienvenida, ${loggedUser.fullName || loggedUser.username}. (${loggedUser.role === 'ADMIN' ? 'Administradora' : 'Vendedora'})`
    );
    await loadData(false, loggedUser);
  };

  // Demo Entry Handler
  const handleEnterDemo = () => {
    setIsDemo(true);
    sessionStorage.setItem('dunamis_mode', 'demo');
    sessionStorage.setItem('dunamis_demo_active', 'true');
    const savedUserStr = sessionStorage.getItem('dunamis_demo_user');
    let demoUser = DEMO_ADMIN_USER;
    if (savedUserStr) {
      try {
        demoUser = JSON.parse(savedUserStr);
      } catch {
        demoUser = DEMO_ADMIN_USER;
      }
    }
    setUser(demoUser);
    void loadData(true, demoUser);
    addToast(
      'info',
      'Modo Demostración Activo',
      'Has ingresado en modo demostración con datos de prueba locales.'
    );
  };

  // Reset Demo Catalog
  const handleResetDemoData = async () => {
    demoStore.resetToDefaults();
    sessionStorage.removeItem('dunamis_demo_user');
    localStorage.removeItem('dunamis_demo_user');
    setUser(DEMO_ADMIN_USER);
    await loadData(true, DEMO_ADMIN_USER);
    addToast(
      'info',
      'Catálogo Demostración Restablecido',
      'Se recargaron los productos, marcas sembradas y facturas iniciales de prueba.'
    );
  };

  const handleLogout = async () => {
    try {
      await inventoryApi.logout(isDemo);
    } finally {
      setUser(null);
      sessionStorage.removeItem('dunamis_mode');
      sessionStorage.removeItem('dunamis_demo_active');
      sessionStorage.removeItem('dunamis_demo_user');
      localStorage.removeItem('dunamis_mode');
      localStorage.removeItem('dunamis_demo_active');
      localStorage.removeItem('dunamis_demo_user');
      setIsDemo(false);
      setProducts([]);
      setTotalInventory(0);
      setLowStockProducts([]);
      setBrands([]);
      setCategories([]);
      setInvoices([]);
      setActiveTab('inventory');
      setShowInactiveProducts(false);
      setCurrentPage(1);
      addToast('info', 'Sesión Finalizada', 'Has cerrado sesión correctamente.');
    }
  };

  // Brand Operations (Admin-only surface)
  const handleCreateBrand = async (input: MarcaInput) => {
    await inventoryApi.createBrand(input, isDemo);
    addToast('success', 'Marca Creada', `Se registró la marca "${input.nombre}".`);
    await loadData(isDemo, user);
  };

  const handleUpdateBrand = async (id: number, input: Partial<MarcaInput>) => {
    await inventoryApi.updateBrand(id, input, isDemo);
    addToast(
      'success',
      'Marca Actualizada',
      input.activa === false
        ? 'Se ha desactivado la marca del catálogo.'
        : `Se actualizaron los datos de la marca #${id}.`
    );
    await loadData(isDemo, user);
  };

  const handleRefreshBrands = async (incluirInactivas = false) => {
    const list = await inventoryApi.getBrands(isDemo, incluirInactivas);
    setBrands(list);
  };

  // Category Action Handlers
  const handleCreateCategory = async (input: CategoriaInput) => {
    await inventoryApi.createCategory(input, isDemo);
    addToast('success', 'Categoría Creada', `Se registró la categoría "${input.nombre}".`);
    await loadData(isDemo, user);
  };

  const handleUpdateCategory = async (id: number, input: Partial<CategoriaInput>) => {
    await inventoryApi.updateCategory(id, input, isDemo);
    addToast(
      'success',
      'Categoría Actualizada',
      input.activa === false
        ? 'Se ha desactivado la categoría del catálogo.'
        : `Se actualizaron los datos de la categoría #${id}.`
    );
    await loadData(isDemo, user);
  };

  const handleRefreshCategories = async (incluirInactivas = false) => {
    const list = await inventoryApi.getCategories(isDemo, incluirInactivas);
    setCategories(list);
  };

  // Product CRUD Handlers
  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setIsProductModalOpen(true);
  };

  const handleOpenEditModal = (prod: Producto) => {
    setEditingProduct(prod);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (input: ProductoInput, editingId?: number) => {
    if (editingId) {
      await inventoryApi.updateProduct(editingId, input, isDemo);
      addToast('success', 'Producto Modificado', `Se actualizaron los datos de "${input.nombre}".`);
    } else {
      await inventoryApi.createProduct(input, isDemo);
      addToast('success', 'Producto Registrado', `Se añadió "${input.nombre}" al inventario.`);
    }
    await refreshInventorySlice(isDemo, user);
  };

  const handleQuickAdjustStock = async (id: number, newCantidad: number) => {
    if (newCantidad < 0) return; // Strict prevent negative stock
    try {
      setUpdatingStockId(id);
      await inventoryApi.updateProduct(id, { cantidad: newCantidad }, isDemo);
      await refreshInventorySlice(isDemo, user);
    } catch (err: any) {
      addToast('error', 'Error de Stock', err.message || 'No se pudo actualizar la cantidad.');
    } finally {
      setUpdatingStockId(null);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deletingProduct) return;
    try {
      await inventoryApi.deleteProduct(deletingProduct.id, isDemo);
      addToast('info', 'Producto Desactivado', `Se desactivó "${deletingProduct.nombre}" del inventario visible.`);
      await refreshInventorySlice(isDemo, user);
    } catch (err: any) {
      addToast('error', 'Error al Eliminar', err.message || 'No se pudo borrar el producto.');
    }
  };

  const handleToggleMostrarInactivos = async (mostrar: boolean) => {
    setShowInactiveProducts(mostrar);
    setCurrentPage(1);
    await refreshInventorySlice(isDemo, user, mostrar);
  };

  const handleReactivateProduct = async (product: Producto) => {
    try {
      await inventoryApi.updateProduct(product.id, { activo: true }, isDemo);
      addToast(
        'success',
        'Producto Reactivado',
        `Se reactivó exitosamente "${product.nombre}" en el catálogo activo.`
      );
      await refreshInventorySlice(isDemo, user);
    } catch (err: any) {
      addToast('error', 'Error de Reactivación', err.message || 'No se pudo reactivar el producto.');
    }
  };

  const handleRestock = async (product: Producto, additionalQty: number) => {
    if (additionalQty <= 0) return;
    try {
      const newStock = product.cantidad + additionalQty;
      await inventoryApi.updateProduct(product.id, { cantidad: newStock }, isDemo);
      addToast(
        'success',
        'Reabastecimiento Registrado',
        `Se añadieron ${additionalQty} unidades a "${product.nombre}". Stock actual: ${newStock} uds.`
      );
      await refreshInventorySlice(isDemo, user);
    } catch (err: any) {
      addToast('error', 'Error de Reabastecimiento', err.message || 'No se pudo actualizar el stock.');
    }
  };

  // Invoice / Sale Handlers
  const handleQuickSale = async (facturaInput: FacturaInput) => {
    const res = await inventoryApi.createInvoice(facturaInput, isDemo, user);
    addToast(
      'success',
      'Factura Emitida',
      `Factura #${res.id} generada para "${res.cliente}". Existencias descontadas automáticamente.`
    );
    await refreshInventorySlice(isDemo, user, undefined, true);
  };

  // Filtered products calculation
  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      // 1. Search query (name, id, or brand name)
      if (debouncedSearchQuery.trim()) {
        const query = debouncedSearchQuery.toLowerCase().trim();
        const matchesName = prod.nombre.toLowerCase().includes(query);
        const matchesId = prod.id.toString().includes(query);
        const matchesBrand = prod.marca?.nombre?.toLowerCase().includes(query) ?? false;
        if (!matchesName && !matchesId && !matchesBrand) return false;
      }

      // 2. Category filter
      if (selectedCategory !== 'TODAS') {
        const prodCatName = typeof prod.categoria === 'object' && prod.categoria !== null
          ? prod.categoria.nombre
          : String(prod.categoria);
        if (prodCatName.toUpperCase() !== selectedCategory.toUpperCase()) {
          return false;
        }
      }

      // 3. Brand filter
      if (selectedBrand !== 'TODAS') {
        if (!prod.marca || prod.marca.id !== selectedBrand) {
          return false;
        }
      }

      // 4. Stock status filter (AGOTADOS = 0 uds, DISPONIBLES > 0 uds)
      if (selectedStockFilter === 'AGOTADOS' && prod.cantidad > 0) {
        return false;
      }
      if (selectedStockFilter === 'DISPONIBLES' && prod.cantidad <= 0) {
        return false;
      }

      return true;
    });
  }, [products, debouncedSearchQuery, selectedCategory, selectedBrand, selectedStockFilter]);

  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safeProductPage = Math.min(Math.max(1, currentPage), totalProductPages);
  const paginatedProducts = useMemo(() => {
    const start = (safeProductPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, safeProductPage]);

  // Loading initial auth gate
  if (isAuthChecking) {
    return (
      <div className="login-screen-wrapper">
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: '3.5rem',
              height: '3.5rem',
              borderRadius: 'var(--radius-lg)',
              background: 'linear-gradient(135deg, var(--color-rosewood) 0%, var(--color-rosewood-deep) 100%)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(148, 73, 96, 0.3)',
              marginBottom: '1rem',
            }}
          >
            <Sparkles size={24} />
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.35rem',
              fontWeight: 700,
              color: 'var(--color-rosewood-deep)',
              marginBottom: '0.35rem',
            }}
          >
            Dunamis Makeup
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Verificando sesión...
          </p>
        </div>
      </div>
    );
  }

  // Unauthenticated: Show ONLY the dedicated login screen
  if (!user) {
    return (
      <>
        <LoginScreen
          onLogin={handleLogin}
          onEnterDemo={handleEnterDemo}
          isBackendOnline={backendOnline}
          onRefreshHealth={refreshBackendHealth}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Authenticated: Show the persistent responsive sidebar with main workspace
  return (
    <div className="app-layout">
      {/* Persistent Responsive Sidebar on Desktop / Off-canvas drawer on Mobile */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        productsCount={products.length}
        invoicesCount={invoices.length}
        brandsCount={brands.length}
        categoriesCount={categories.length}
        isAdmin={isAdmin}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Workspace Column */}
      <div className="app-main-column">
        {/* Mobile Header (< 1024px) with Hamburger Navigation */}
        <MobileHeader
          user={user}
          isDemo={isDemo}
          backendOnline={backendOnline}
          isLoading={isLoading}
          onOpenSidebar={() => setIsMobileSidebarOpen(true)}
          onToggleDemo={handleToggleDemo}
          onRefresh={() => loadData(isDemo, user)}
          onLogout={handleLogout}
        />

        {/* Desktop Workspace Context Bar (>= 1024px) */}
        <DesktopTopBar
          activeTab={activeTab}
          user={user}
          isDemo={isDemo}
          backendOnline={backendOnline}
          isLoading={isLoading}
          onRefresh={() => loadData(isDemo, user)}
          onToggleDemo={handleToggleDemo}
          onToggleDemoRole={isDemo ? handleToggleDemoRole : undefined}
          onLogout={handleLogout}
        />

        <main className="main-content">
          {/* Visible notice for demo mode */}
          {isDemo && (
            <DemoNoticeBanner onResetDefaults={handleResetDemoData} />
          )}

          {/* Error notification banner */}
          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => loadData(false, user)}
              onUseDemo={() => {
                setIsDemo(true);
                sessionStorage.setItem('dunamis_mode', 'demo');
                sessionStorage.setItem('dunamis_demo_active', 'true');
                void loadData(true, user);
              }}
            />
          )}

          {/* TAB 1: Inventory Management */}
          {activeTab === 'inventory' && (
            <>
              {/* Inventory Status Bar: single valuation metric */}
              <InventoryStatusBar
                totalInventory={totalInventory}
                totalSKUs={products.length}
                showFinancialSummary={user.role === 'ADMIN'}
              />

              {/* Consolidated single ordered group of controls */}
              <ProductToolbar
                searchQuery={searchQuery}
                onSearchChange={(q) => {
                  setSearchQuery(q);
                  setCurrentPage(1);
                }}
                selectedBrand={selectedBrand}
                onSelectBrand={(b) => {
                  setSelectedBrand(b);
                  setCurrentPage(1);
                }}
                brands={brands}
                categories={categories}
                selectedCategory={selectedCategory}
                onSelectCategory={(c) => {
                  setSelectedCategory(c);
                  setCurrentPage(1);
                }}
                selectedStockFilter={selectedStockFilter}
                onSelectStockFilter={(s) => {
                  setSelectedStockFilter(s);
                  setCurrentPage(1);
                }}
                viewMode={viewMode}
                onToggleViewMode={setViewMode}
                onOpenCreateModal={isAdmin ? handleOpenCreateModal : undefined}
                criticalCount={lowStockProducts.length}
                onOpenLowStockDrawer={() => setIsLowStockDrawerOpen(true)}
                isAdmin={isAdmin}
                mostrarInactivos={showInactiveProducts}
                onToggleMostrarInactivos={handleToggleMostrarInactivos}
              />

              {/* Content presentation */}
              {isLoading ? (
                <TableSkeleton />
              ) : filteredProducts.length === 0 ? (
                <EmptyState
                  title={
                    products.length === 0
                      ? 'El inventario está actualmente vacío'
                      : 'No se encontraron referencias'
                  }
                  description={
                    products.length === 0
                      ? isAdmin
                        ? 'Aún no se han registrado productos cosméticos en este catálogo. Comienza añadiendo el primero.'
                        : 'El inventario está vacío actualmente. Consulta con la administración.'
                      : 'No hay productos que coincidan con los filtros seleccionados o el término de búsqueda.'
                  }
                  actionText={
                    products.length === 0
                      ? isAdmin
                        ? '+ Registrar primer producto'
                        : undefined
                      : 'Restablecer filtros'
                  }
                  onAction={
                    products.length === 0
                      ? isAdmin
                        ? handleOpenCreateModal
                        : undefined
                      : () => {
                          setSearchQuery('');
                          setSelectedBrand('TODAS');
                          setSelectedCategory('TODAS');
                          setSelectedStockFilter('TODOS');
                          setCurrentPage(1);
                        }
                  }
                />
              ) : (
                <>
                  {viewMode === 'table' ? (
                    <ProductTable
                      products={paginatedProducts}
                      onEdit={handleOpenEditModal}
                      onDelete={(prod) => setDeletingProduct(prod)}
                      onQuickAdjustStock={handleQuickAdjustStock}
                      updatingStockId={updatingStockId}
                      isAdmin={isAdmin}
                      onReactivate={handleReactivateProduct}
                    />
                  ) : (
                    <ProductGrid
                      products={paginatedProducts}
                      onEdit={handleOpenEditModal}
                      onDelete={(prod) => setDeletingProduct(prod)}
                      onQuickAdjustStock={handleQuickAdjustStock}
                      updatingStockId={updatingStockId}
                      isAdmin={isAdmin}
                      onReactivate={handleReactivateProduct}
                    />
                  )}
                  <PaginationControls
                    currentPage={safeProductPage}
                    totalItems={filteredProducts.length}
                    pageSize={ITEMS_PER_PAGE}
                    onPageChange={setCurrentPage}
                    itemLabel="productos"
                  />
                </>
              )}
            </>
          )}

          {/* TAB 2: Categories Management View */}
          {activeTab === 'categories' && (
            isAdmin ? (
              <Suspense fallback={<TableSkeleton />}>
                <CategoryManagementView
                  categories={categories}
                  onCreateCategory={handleCreateCategory}
                  onUpdateCategory={handleUpdateCategory}
                  onRefreshCategories={handleRefreshCategories}
                  isAdmin={isAdmin}
                />
              </Suspense>
            ) : (
              <EmptyState
                title="Acceso Restringido"
                description="La gestión de categorías cosméticas está reservada exclusivamente para usuarias con rol de Administradora."
                actionText="Volver al Inventario"
                onAction={() => setActiveTab('inventory')}
              />
            )
          )}

          {/* TAB 3: Brand Management View */}
          {activeTab === 'brands' && (
            isAdmin ? (
              <Suspense fallback={<TableSkeleton />}>
                <BrandManagementView
                  brands={brands}
                  onCreateBrand={handleCreateBrand}
                  onUpdateBrand={handleUpdateBrand}
                  onRefreshBrands={handleRefreshBrands}
                  isAdmin={isAdmin}
                />
              </Suspense>
            ) : (
              <EmptyState
                title="Acceso Restringido"
                description="La gestión de marcas cosméticas está reservada exclusivamente para usuarias con rol de Administradora."
                actionText="Volver al Inventario"
                onAction={() => setActiveTab('inventory')}
              />
            )
          )}

          {/* TAB 4: Invoice History & Sales View */}
          {activeTab === 'invoices' && (
            <Suspense fallback={<TableSkeleton />}>
              <InvoiceHistoryView
                invoices={invoices}
                isLoading={isLoading}
                user={user}
                onOpenSaleModal={() => setIsSaleModalOpen(true)}
                onViewInvoiceDetails={(invoiceId) => setViewingInvoiceId(invoiceId)}
              />
            </Suspense>
          )}

          {/* TAB 5: Monthly Sales Report View */}
          {activeTab === 'monthly-sales' && (
            <Suspense fallback={<TableSkeleton />}>
              <MonthlySalesView
                invoices={invoices}
                isLoading={isLoading}
                isDemo={isDemo}
                onViewInvoiceDetails={(invoiceId) => setViewingInvoiceId(invoiceId)}
              />
            </Suspense>
          )}
        </main>
      </div>

      {/* Slide-over Drawer for Agotados */}
      <LowStockDrawer
        isOpen={isLowStockDrawerOpen}
        onClose={() => setIsLowStockDrawerOpen(false)}
        lowStockProducts={lowStockProducts}
        onRestockProduct={handleRestock}
        isAdmin={isAdmin}
      />

      {/* Product Create / Edit Modal */}
      <Suspense fallback={null}>
        {isProductModalOpen && (
          <ProductModal
            isOpen={isProductModalOpen}
            onClose={() => setIsProductModalOpen(false)}
            onSubmit={handleSaveProduct}
            editingProduct={editingProduct}
            brands={brands}
            categories={categories}
            onOpenBrandManagement={isAdmin ? () => setIsBrandModalOpen(true) : undefined}
            onOpenCategoryManagement={isAdmin ? () => setIsCategoryModalOpen(true) : undefined}
            isAdmin={isAdmin}
          />
        )}
      </Suspense>

      {/* Quick Sale / Create Invoice Modal (Preserved base checkout) */}
      <Suspense fallback={null}>
        {isSaleModalOpen && (
          <QuickSaleModal
            isOpen={isSaleModalOpen}
            onClose={() => setIsSaleModalOpen(false)}
            products={products}
            onSaleSuccess={handleQuickSale}
            isDemo={isDemo}
          />
        )}
      </Suspense>

      {/* Invoice Detail & Print Modal */}
      <Suspense fallback={null}>
        {viewingInvoiceId !== null && (
          <InvoiceDetailModal
            invoiceId={viewingInvoiceId}
            onClose={() => setViewingInvoiceId(null)}
            isDemo={isDemo}
            currentUser={user}
            onInvoiceUpdated={() => refreshInventorySlice(isDemo, user, undefined, true)}
          />
        )}
      </Suspense>

      {/* Admin-only Brand Management Modal (retained for modal triggers from ProductModal) */}
      <Suspense fallback={null}>
        {isAdmin && isBrandModalOpen && (
          <BrandManagementModal
            isOpen={isBrandModalOpen}
            onClose={() => setIsBrandModalOpen(false)}
            brands={brands}
            onCreateBrand={handleCreateBrand}
            onUpdateBrand={handleUpdateBrand}
            onRefreshBrands={handleRefreshBrands}
          />
        )}
      </Suspense>

      {/* Admin-only Category Management Modal */}
      <Suspense fallback={null}>
        {isAdmin && isCategoryModalOpen && (
          <CategoryManagementModal
            isOpen={isCategoryModalOpen}
            onClose={() => setIsCategoryModalOpen(false)}
            categories={categories}
            onCreateCategory={handleCreateCategory}
            onUpdateCategory={handleUpdateCategory}
            onRefreshCategories={handleRefreshCategories}
          />
        )}
      </Suspense>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!deletingProduct}
        product={deletingProduct}
        onClose={() => setDeletingProduct(null)}
        onConfirm={handleDeleteProduct}
      />

      {/* Toast feedback notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default App;
