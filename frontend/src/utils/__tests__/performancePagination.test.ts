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

const { PaginationControls } = await import('../../components/PaginationControls.tsx');
const { useDebouncedValue } = await import('../../hooks/useDebouncedValue.ts');

const currentDir = dirname(fileURLToPath(import.meta.url));
const srcDir = resolve(currentDir, '../..');

describe('Pruebas Unitarias - Rendimiento, Code-Splitting y Paginación (Spec 013)', () => {
  it('PaginationControls permanece oculto cuando totalItems <= pageSize', () => {
    const equalHtml = renderToStaticMarkup(
      React.createElement(PaginationControls, {
        currentPage: 1,
        totalItems: 24,
        pageSize: 24,
        onPageChange: () => {},
        itemLabel: 'productos',
      })
    );
    assert.equal(equalHtml, '');

    const smallerHtml = renderToStaticMarkup(
      React.createElement(PaginationControls, {
        currentPage: 1,
        totalItems: 5,
        pageSize: 20,
        onPageChange: () => {},
        itemLabel: 'facturas',
      })
    );
    assert.equal(smallerHtml, '');
  });

  it('PaginationControls renderiza navegación accesible cuando totalItems > pageSize', () => {
    const page1Html = renderToStaticMarkup(
      React.createElement(PaginationControls, {
        currentPage: 1,
        totalItems: 50,
        pageSize: 24,
        onPageChange: () => {},
        itemLabel: 'productos',
      })
    );

    assert.match(page1Html, /aria-label="Paginación de resultados"/);
    assert.match(page1Html, /1–24/);
    assert.match(page1Html, /50/);
    assert.match(page1Html, /productos/);
    assert.match(page1Html, /Página 1 de 3/);
    assert.match(page1Html, /<button[^>]*disabled=""[^>]*aria-label="Página anterior"/);
    assert.doesNotMatch(page1Html, /<button[^>]*disabled=""[^>]*aria-label="Página siguiente"/);

    const page3Html = renderToStaticMarkup(
      React.createElement(PaginationControls, {
        currentPage: 3,
        totalItems: 50,
        pageSize: 24,
        onPageChange: () => {},
        itemLabel: 'productos',
      })
    );

    assert.match(page3Html, /49–50/);
    assert.match(page3Html, /Página 3 de 3/);
    assert.doesNotMatch(page3Html, /<button[^>]*disabled=""[^>]*aria-label="Página anterior"/);
    assert.match(page3Html, /<button[^>]*disabled=""[^>]*aria-label="Página siguiente"/);
  });

  it('useDebouncedValue entrega el valor inmediato cuando delayMs <= 0 y valor inicial con delay positivo', () => {
    const Probe: React.FC<{ value: string; delayMs?: number }> = ({ value, delayMs }) => {
      const debounced = useDebouncedValue(value, delayMs);
      return React.createElement('span', null, debounced);
    };

    const immediateHtml = renderToStaticMarkup(
      React.createElement(Probe, { value: 'rubor', delayMs: 0 })
    );
    assert.equal(immediateHtml, '<span>rubor</span>');

    const defaultHtml = renderToStaticMarkup(
      React.createElement(Probe, { value: 'labial' })
    );
    assert.equal(defaultHtml, '<span>labial</span>');
  });

  it('App.tsx usa React.lazy, Suspense, refreshInventorySlice, useDebouncedValue y PaginationControls', () => {
    const appSource = readFileSync(resolve(srcDir, 'App.tsx'), 'utf8');

    assert.match(appSource, /React\.lazy\(/);
    assert.match(appSource, /<Suspense\s+fallback=/);
    assert.match(appSource, /refreshInventorySlice/);
    assert.match(appSource, /useDebouncedValue\(/);
    assert.match(appSource, /PaginationControls/);
    assert.match(appSource, /ITEMS_PER_PAGE\s*=\s*24/);

    const lazyComponents = [
      'InvoiceHistoryView',
      'MonthlySalesView',
      'BrandManagementView',
      'CategoryManagementView',
      'ProductModal',
      'QuickSaleModal',
      'InvoiceDetailModal',
      'BrandManagementModal',
      'CategoryManagementModal',
    ];

    for (const componentName of lazyComponents) {
      assert.equal(
        new RegExp(`import\\s*\\{[^}]*\\b${componentName}\\b`).test(appSource),
        false,
        `App.tsx no debe importar estáticamente ${componentName}`
      );
      assert.match(
        appSource,
        new RegExp(`React\\.lazy\\([\\s\\S]*?${componentName}`),
        `App.tsx debe cargar ${componentName} con React.lazy`
      );
    }
  });

  it('InvoiceHistoryView, MonthlySalesView e InvoiceDetailModal cargan pdfGenerator dinámicamente con import()', () => {
    const pdfConsumers = [
      'components/InvoiceHistoryView.tsx',
      'components/MonthlySalesView.tsx',
      'components/InvoiceDetailModal.tsx',
    ];

    for (const relPath of pdfConsumers) {
      const source = readFileSync(resolve(srcDir, relPath), 'utf8');
      assert.equal(
        /^\s*import\s+[\s\S]*?from\s+['"][^'"]*pdfGenerator['"]/m.test(source),
        false,
        `${relPath} no debe tener import estático de pdfGenerator`
      );
      assert.match(
        source,
        /await\s+import\(\s*['"]\.\.\/services\/pdfGenerator['"]\s*\)/,
        `${relPath} debe cargar pdfGenerator mediante import() dinámico`
      );
    }
  });
});
