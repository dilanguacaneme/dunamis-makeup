import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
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

const { InventoryStatusBar } = await import('../InventoryStatusBar.tsx');

describe('Pruebas Unitarias - InventoryStatusBar (Spec 011 RF-006)', () => {
  it('debe mostrar la valoración total del inventario en COP cuando showFinancialSummary es true (ADMIN)', () => {
    const html = renderToStaticMarkup(
      React.createElement(InventoryStatusBar, {
        totalInventory: 1250000,
        totalSKUs: 24,
        showFinancialSummary: true,
      })
    );

    assert.match(html, /Valoración total del inventario/);
    assert.match(html, />COP</);
    assert.match(html, /1\.250\.000/);
    assert.match(html, />24</);
    assert.doesNotMatch(html, /Estado del Catálogo/);
  });

  it('debe mantener retrocompatibilidad mostrando resumen financiero si showFinancialSummary se omite', () => {
    const html = renderToStaticMarkup(
      React.createElement(InventoryStatusBar, {
        totalInventory: 500000,
        totalSKUs: 10,
      })
    );

    assert.match(html, /Valoración total del inventario/);
    assert.match(html, />COP</);
    assert.match(html, /500\.000/);
    assert.match(html, />10</);
  });

  it('debe ocultar el bloque monetario y mostrar Estado del Catálogo cuando showFinancialSummary es false (VENDEDOR)', () => {
    const html = renderToStaticMarkup(
      React.createElement(InventoryStatusBar, {
        totalInventory: 1250000,
        totalSKUs: 18,
        showFinancialSummary: false,
      })
    );

    assert.match(html, /Estado del Catálogo/);
    assert.match(html, /18/);
    assert.match(html, /referencias activas/);
    assert.doesNotMatch(html, /Valoración total del inventario/);
    assert.doesNotMatch(html, />COP</);
    assert.doesNotMatch(html, /1\.250\.000/);
  });
});
