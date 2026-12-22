import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-zA-Z0-9]+$/.test(specifier) &&
      context.parentURL
    ) {
      for (const ext of ['.ts', '.tsx']) {
        const candidateUrl = new URL(`${specifier}${ext}`, context.parentURL);
        if (existsSync(fileURLToPath(candidateUrl))) {
          return nextResolve(`${specifier}${ext}`, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.tsx')) {
      const filePath = fileURLToPath(url);
      const source = readFileSync(filePath, 'utf8');
      const transpiled = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2023,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      });
      return {
        format: 'module',
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { CategoryBadge } = await import('../CategoryBadge.tsx');
const { ConfirmDialog } = await import('../ConfirmDialog.tsx');
const { DeleteConfirmModal } = await import('../StateViews.tsx');
const { Sidebar } = await import('../Sidebar.tsx');
const { DesktopTopBar } = await import('../DesktopTopBar.tsx');
const { ProductTable } = await import('../ProductTable.tsx');
const { ProductGrid } = await import('../ProductGrid.tsx');

const currentDir = dirname(fileURLToPath(import.meta.url));
const componentsDir = resolve(currentDir, '..');

describe('Pruebas Unitarias - Accesibilidad y UI Rosewood (Spec 012)', () => {
  it('CategoryBadge renderiza clases Rosewood para zonas cosméticas, categorías dinámicas y nulos', () => {
    const rostroHtml = renderToStaticMarkup(
      React.createElement(CategoryBadge, { category: 'Rostro' })
    );
    assert.match(rostroHtml, /class="badge-category badge-rostro"/);
    assert.match(rostroHtml, />Rostro</);

    const dynamicHtml = renderToStaticMarkup(
      React.createElement(CategoryBadge, {
        category: { id: 10, nombre: 'Cuidado Facial', activa: true },
      })
    );
    assert.match(dynamicHtml, /class="badge-category badge-generic"/);
    assert.match(dynamicHtml, />Cuidado Facial</);

    const nullHtml = renderToStaticMarkup(
      React.createElement(CategoryBadge, { category: null })
    );
    assert.match(nullHtml, /class="badge-category badge-generic"/);
    assert.match(nullHtml, />General</);
  });

  it('ConfirmDialog no renderiza nada cerrado y expone role="alertdialog" y aria-modal="true" al abrirse', () => {
    const closedHtml = renderToStaticMarkup(
      React.createElement(ConfirmDialog, {
        isOpen: false,
        title: 'Desactivar marca',
        message: 'Confirmación',
        onConfirm: () => {},
        onCancel: () => {},
      })
    );
    assert.equal(closedHtml, '');

    const openHtml = renderToStaticMarkup(
      React.createElement(ConfirmDialog, {
        isOpen: true,
        title: 'Desactivar marca',
        message: '¿Estás segura de desactivar la marca "Rare Beauty"?',
        detail: 'Los productos existentes conservarán su historial.',
        confirmLabel: 'Sí, desactivar marca',
        cancelLabel: 'Cancelar',
        variant: 'warning',
        onConfirm: () => {},
        onCancel: () => {},
      })
    );

    assert.match(openHtml, /role="alertdialog"/);
    assert.match(openHtml, /aria-modal="true"/);
    assert.match(openHtml, /aria-label="Cerrar diálogo de confirmación"/);
    assert.match(openHtml, /Desactivar marca/);
    assert.match(openHtml, /Rare Beauty/);
    assert.match(openHtml, /Los productos existentes conservarán su historial\./);
    assert.match(openHtml, /Sí, desactivar marca/);
    assert.match(openHtml, /Cancelar/);
  });

  it('Sidebar usa <span> para la marca y DesktopTopBar promueve el título activo a <h1> (RF-007)', () => {
    const sidebarHtml = renderToStaticMarkup(
      React.createElement(Sidebar, {
        activeTab: 'inventory',
        onTabChange: () => {},
        productsCount: 12,
        invoicesCount: 4,
        brandsCount: 5,
        categoriesCount: 4,
        isAdmin: true,
        isMobileOpen: false,
        onCloseMobile: () => {},
      })
    );

    assert.match(sidebarHtml, /<span class="sidebar-brand-title">Dunamis Makeup<\/span>/);
    assert.doesNotMatch(sidebarHtml, /<h1/);

    const topBarHtml = renderToStaticMarkup(
      React.createElement(DesktopTopBar, {
        activeTab: 'inventory',
        user: { username: 'maryuri', fullName: 'Maryuri Admin', role: 'ADMIN' },
        isDemo: true,
        backendOnline: false,
        isLoading: false,
        onRefresh: () => {},
        onToggleDemo: () => {},
        onLogout: () => {},
      })
    );

    assert.match(topBarHtml, /<h1 class="desktop-topbar-title">Inventario Cosmético<\/h1>/);
  });

  it('ProductTable y ProductGrid incluyen aria-label descriptivos y omiten rutas GET en tooltips', () => {
    const sampleProduct = {
      id: 7,
      nombre: 'Rubor Líquido Soft Pinch',
      precio: 145000,
      cantidad: 0,
      totalProducto: 0,
      categoria: 'Rostro',
      marca: { id: 1, nombre: 'Rare Beauty', activa: true },
      activo: true,
    };

    const tableHtml = renderToStaticMarkup(
      React.createElement(ProductTable, {
        products: [sampleProduct],
        onEdit: () => {},
        onDelete: () => {},
        onQuickAdjustStock: () => {},
        updatingStockId: null,
        isAdmin: true,
      })
    );

    assert.match(tableHtml, /aria-label="Disminuir existencias de Rubor Líquido Soft Pinch"/);
    assert.match(tableHtml, /aria-label="Aumentar existencias de Rubor Líquido Soft Pinch"/);
    assert.match(tableHtml, /aria-label="Editar Rubor Líquido Soft Pinch"/);
    assert.match(tableHtml, /aria-label="Eliminar o desactivar Rubor Líquido Soft Pinch"/);
    assert.match(tableHtml, /class="badge-category badge-rostro"/);
    assert.doesNotMatch(tableHtml, /GET \/producto\/acabarse/);

    const gridHtml = renderToStaticMarkup(
      React.createElement(ProductGrid, {
        products: [sampleProduct],
        onEdit: () => {},
        onDelete: () => {},
        onQuickAdjustStock: () => {},
        updatingStockId: null,
        isAdmin: true,
      })
    );

    assert.match(gridHtml, /aria-label="Disminuir existencias de Rubor Líquido Soft Pinch"/);
    assert.match(gridHtml, /aria-label="Aumentar existencias de Rubor Líquido Soft Pinch"/);
    assert.match(gridHtml, /aria-label="Editar Rubor Líquido Soft Pinch"/);
    assert.match(gridHtml, /aria-label="Eliminar o desactivar Rubor Líquido Soft Pinch"/);
    assert.match(gridHtml, /class="badge-category badge-rostro"/);
    assert.doesNotMatch(gridHtml, /GET \/producto\/acabarse/);
  });

  it('DeleteConfirmModal usa copy honesto sin prometer eliminación permanente absoluta (RF-009)', () => {
    const html = renderToStaticMarkup(
      React.createElement(DeleteConfirmModal, {
        isOpen: true,
        product: {
          id: 12,
          nombre: 'Labial Velvet Matte',
          precio: 68000,
          cantidad: 4,
          totalProducto: 272000,
          categoria: 'Labios',
          activo: true,
        },
        onClose: () => {},
        onConfirm: async () => {},
      })
    );

    assert.match(html, /role="dialog"/);
    assert.match(html, /aria-modal="true"/);
    assert.doesNotMatch(html, /eliminar permanentemente/i);
    assert.match(html, /desactiv/i);
    assert.match(html, /facturas|historial/i);
  });

  it('ninguna vista o modal clave conserva window.confirm(), rutas técnicas ni clases indefinidas', () => {
    const targetFiles = [
      'BrandManagementView.tsx',
      'CategoryManagementView.tsx',
      'MonthlySalesView.tsx',
      'InvoiceHistoryView.tsx',
      'ProductToolbar.tsx',
      'ProductTable.tsx',
      'ProductGrid.tsx',
      'BrandManagementModal.tsx',
      'CategoryManagementModal.tsx',
      'LowStockDrawer.tsx',
      'ProductModal.tsx',
      'StateViews.tsx',
    ];

    for (const file of targetFiles) {
      const source = readFileSync(resolve(componentsDir, file), 'utf8');
      assert.equal(
        source.includes('window.confirm('),
        false,
        `${file} no debe usar window.confirm()`
      );
      assert.equal(
        /\((GET|POST|PATCH|PUT|DELETE)\s+\//.test(source),
        false,
        `${file} no debe exponer rutas técnicas REST en la UI`
      );
      assert.equal(
        source.includes('hidden sm:inline'),
        false,
        `${file} no debe usar la utilidad Tailwind indefinida hidden sm:inline`
      );
      assert.equal(
        /\binput-(field|select)\b/.test(source),
        false,
        `${file} no debe usar clases indefinidas input-field o input-select`
      );
    }
  });
});
