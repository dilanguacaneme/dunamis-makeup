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

const { LoginScreen } = await import('../LoginScreen.tsx');

interface ElementNode {
  type?: unknown;
  props?: Record<string, unknown>;
}

function findElement(
  node: unknown,
  predicate: (el: ElementNode) => boolean
): ElementNode | null {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const match = findElement(item, predicate);
      if (match) return match;
    }
    return null;
  }
  const el = node as ElementNode;
  if (predicate(el)) {
    return el;
  }
  if (el.props && 'children' in el.props) {
    return findElement(el.props.children, predicate);
  }
  return null;
}

function triggerInputChange(tree: unknown, inputId: string, value: string): void {
  const input = findElement(
    tree,
    (el) => el.type === 'input' && el.props?.id === inputId
  );
  assert.ok(input?.props, `Debe existir el input #${inputId}`);
  const onChange = input.props.onChange;
  assert.equal(typeof onChange, 'function');
  (onChange as (e: { target: { value: string } }) => void)({ target: { value } });
}

function submitLoginForm(
  tree: unknown,
  onPreventDefault?: () => void
): Promise<void> {
  const form = findElement(tree, (el) => el.type === 'form');
  assert.ok(form?.props, 'Debe existir el elemento <form>');
  const onSubmit = form.props.onSubmit;
  assert.equal(typeof onSubmit, 'function');
  return (onSubmit as (e: { preventDefault: () => void }) => Promise<void>)({
    preventDefault: () => {
      onPreventDefault?.();
    },
  });
}

interface ReactInternalsWithDispatcher {
  H: {
    useState: <T>(initial: T | (() => T)) => [T, (next: T | ((prev: T) => T)) => void];
  } | null;
}

function createLoginScreenHarness(props: {
  onLogin: (username: string, password: string) => Promise<void>;
  onEnterDemo: () => void;
}) {
  const states: unknown[] = [];
  let hookCursor = 0;

  const renderTree = (): React.ReactElement => {
    const internals = (
      React as unknown as {
        __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: ReactInternalsWithDispatcher;
      }
    ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

    const prevDispatcher = internals.H;
    hookCursor = 0;
    internals.H = {
      useState<T>(initial: T | (() => T)) {
        const idx = hookCursor++;
        if (!(idx in states)) {
          states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
        }
        const setState = (next: T | ((prev: T) => T)) => {
          states[idx] =
            typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next;
        };
        return [states[idx] as T, setState];
      },
    };

    try {
      return LoginScreen(props) as React.ReactElement;
    } finally {
      internals.H = prevDispatcher;
    }
  };

  return {
    renderTree,
    renderHtml: () => renderToStaticMarkup(renderTree()),
  };
}

describe('Pruebas Unitarias - LoginScreen (Spec 010 RF-014)', () => {
  it('debe renderizar formulario inicial, inputs requeridos, botón Iniciar Sesión y acceso demo con react-dom/server', () => {
    const html = renderToStaticMarkup(
      React.createElement(LoginScreen, {
        onLogin: async () => {},
        onEnterDemo: () => {},
      })
    );

    assert.match(html, /<form>/);
    assert.match(html, /Dunamis Makeup/);
    assert.match(html, /Gestión y Control de Inventario/);
    assert.match(html, /id="login-screen-username"/);
    assert.match(html, /type="text"/);
    assert.match(html, /autoComplete="username"|autocomplete="username"/);
    assert.match(html, /id="login-screen-password"/);
    assert.match(html, /type="password"/);
    assert.match(html, /autoComplete="current-password"|autocomplete="current-password"/);
    assert.match(html, /type="submit"/);
    assert.match(html, /Iniciar Sesión/);
    assert.match(html, /class="btn-demo-access"/);
    assert.match(html, /Explorar con datos ficticios/);
    assert.match(html, /Demostración local aislada/);
    assert.doesNotMatch(html, /role="alert"/);
  });

  it('debe invocar onEnterDemo al accionar el botón de modo demostración', () => {
    let demoCalls = 0;
    const harness = createLoginScreenHarness({
      onLogin: async () => {},
      onEnterDemo: () => {
        demoCalls += 1;
      },
    });

    const tree = harness.renderTree();
    const demoButton = findElement(
      tree,
      (el) => el.type === 'button' && el.props?.className === 'btn-demo-access'
    );
    assert.ok(demoButton?.props, 'Debe existir el botón de acceso demo');

    const onClick = demoButton.props.onClick;
    assert.equal(typeof onClick, 'function');
    (onClick as () => void)();

    assert.equal(demoCalls, 1);
  });

  it('debe mostrar alerta de validación cuando usuario o contraseña están vacíos o con solo espacios', async () => {
    let loginCalled = false;
    const harness = createLoginScreenHarness({
      onLogin: async () => {
        loginCalled = true;
      },
      onEnterDemo: () => {},
    });

    triggerInputChange(harness.renderTree(), 'login-screen-username', '   ');

    let prevented = false;
    await submitLoginForm(harness.renderTree(), () => {
      prevented = true;
    });

    assert.equal(prevented, true);
    assert.equal(loginCalled, false);

    const htmlAfterValidation = harness.renderHtml();
    assert.match(htmlAfterValidation, /role="alert"/);
    assert.match(htmlAfterValidation, /Por favor ingresa tu nombre de usuario y contraseña\./);
  });

  it('debe mostrar estado de envío en curso, recortar usuario y renderizar error si onLogin falla', async () => {
    let rejectNext: ((err: Error) => void) | null = null;
    const receivedCreds: Array<{ username: string; password: string }> = [];

    const harness = createLoginScreenHarness({
      onLogin: (username, password) => {
        receivedCreds.push({ username, password });
        return new Promise<void>((_resolve, reject) => {
          rejectNext = reject;
        });
      },
      onEnterDemo: () => {},
    });

    const tree0 = harness.renderTree();
    triggerInputChange(tree0, 'login-screen-username', '  maryuri  ');
    triggerInputChange(tree0, 'login-screen-password', 'clave123');

    const submitPromise = submitLoginForm(harness.renderTree());

    const submittingHtml = harness.renderHtml();
    assert.match(submittingHtml, /Verificando credenciales\.\.\./);
    assert.match(submittingHtml, /disabled=""/);
    assert.deepEqual(receivedCreds, [{ username: 'maryuri', password: 'clave123' }]);

    rejectNext!(new Error('Usuario o contraseña inválidos'));
    await submitPromise;

    const errorHtml = harness.renderHtml();
    assert.match(errorHtml, /role="alert"/);
    assert.match(errorHtml, /Usuario o contraseña inválidos/);
    assert.match(errorHtml, /Iniciar Sesión/);
    assert.doesNotMatch(errorHtml, /disabled=""/);

    // Verificar mensaje fallback cuando el error no trae message
    const submitPromise2 = submitLoginForm(harness.renderTree());
    rejectNext!(new Error(''));
    await submitPromise2;

    const fallbackErrorHtml = harness.renderHtml();
    assert.match(
      fallbackErrorHtml,
      /No fue posible iniciar sesión\. Verifique sus credenciales y la conexión con el servidor\./
    );
  });
});
