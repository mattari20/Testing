import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTemplatePageDecorations,
  resolveTemplatePageGeometry,
  shouldRenderTemplatePageNumber,
  createTemplateAwareColumnLayout
} from '../src/layout/template-page-decoration-contract.js';

test('missing template declarations disable page numbers, borders, headers and footers', () => {
  const result = normalizeTemplatePageDecorations({});
  assert.equal(result.pageNumbers.supported, false);
  assert.equal(result.border.supported, false);
  assert.equal(result.header.supported, false);
  assert.equal(result.footer.supported, false);
  assert.equal(shouldRenderTemplatePageNumber(result, 3), false);
});

test('page numbers are shown only after final pagination has more than one page', () => {
  const decorations = normalizeTemplatePageDecorations({
    pageDecorations: { pageNumbers: { supported: true, showOnlyWhenMultiplePages: true, placement: 'footer-end' } }
  });
  assert.equal(shouldRenderTemplatePageNumber(decorations, 1), false);
  assert.equal(shouldRenderTemplatePageNumber(decorations, 2), true);
  assert.equal(decorations.pageNumbers.placement, 'footer-end');
});

test('unsupported borders cannot be enabled by stray styling tokens', () => {
  const decorations = normalizeTemplatePageDecorations({
    pageDecorations: { border: { supported: false, width: 4, styleToken: 'border-heavy' } }
  });
  assert.equal(decorations.border.supported, false);
  assert.equal(decorations.border.width, 0);
  assert.equal(decorations.border.styleToken, null);
});

test('header and footer reserve only declared measured space on applicable pages', () => {
  const capabilities = {
    pageDecorations: {
      header: { supported: true, height: 72, repeatOnContinuation: true },
      footer: { supported: true, height: 30, repeatOnContinuation: false }
    }
  };
  const first = resolveTemplatePageGeometry({ page: { width: 800, height: 1100, margins: 40 }, capabilities, pageIndex: 1 });
  const continuation = resolveTemplatePageGeometry({ page: { width: 800, height: 1100, margins: 40 }, capabilities, pageIndex: 2 });
  assert.equal(first.margins.top, 112);
  assert.equal(first.margins.bottom, 70);
  assert.equal(continuation.margins.top, 112);
  assert.equal(continuation.margins.bottom, 40);
  assert.equal(first.contentHeight, 918);
  assert.equal(continuation.contentHeight, 948);
});

test('spatial columns paginate independently and align by page index', () => {
  const columns = [
    { id: 'sidebar', blocks: [{ id: 's1', height: 100 }, { id: 's2', height: 100 }] },
    { id: 'main', blocks: [{ id: 'm1', height: 650 }, { id: 'm2', height: 650 }] }
  ];
  const result = createTemplateAwareColumnLayout({
    columns,
    page: { width: 800, height: 800, margins: 50 },
    capabilities: {}
  });
  assert.equal(result.pageCount, 2);
  assert.deepEqual(result.pages[0].columns.map(column => column.fragments.length), [2, 1]);
  assert.deepEqual(result.pages[1].columns.map(column => column.fragments.length), [0, 1]);
  assert.equal(result.pages[1].columns[1].fragments[0].blockId, 'm2');
});

test('invalid page furniture geometry is rejected rather than overlapping content', () => {
  assert.throws(() => resolveTemplatePageGeometry({
    page: { width: 500, height: 600, margins: 20 },
    capabilities: { pageDecorations: { header: { supported: true, height: 550 } } }
  }), /invalid or non-positive/);
});


test('continuation pages use their own header and footer reservation geometry', () => {
  const result = createTemplateAwareColumnLayout({
    columns: [{ id: 'main', blocks: [
      { id: 'first-page-content', height: 820 },
      { id: 'continuation-content', height: 500 }
    ] }],
    page: { width: 800, height: 1000, margins: 40 },
    capabilities: {
      pageDecorations: {
        header: { supported: true, height: 80, repeatOnContinuation: true },
        footer: { supported: true, height: 60, repeatOnContinuation: false }
      }
    }
  });
  assert.equal(result.pageCount, 2);
  assert.equal(result.pages[0].columns[0].remainingHeight, 0);
  assert.equal(result.pages[1].columns[0].fragments[0].blockId, 'continuation-content');
  assert.equal(result.pages[1].columns[0].remainingHeight, 340);
});


test('page output carries final page-number and template furniture descriptors', () => {
  const capabilities = {
    pageDecorations: {
      pageNumbers: { supported: true, placement: 'footer-end' },
      border: { supported: true, width: 2, styleToken: 'template-border' },
      header: { supported: true, height: 40, repeatOnContinuation: true }
    }
  };
  const onePage = createTemplateAwareColumnLayout({
    columns: [{ id: 'main', blocks: [{ id: 'only', height: 100 }] }],
    page: { width: 800, height: 1000, margins: 40 },
    capabilities
  });
  assert.equal(onePage.pages[0].pageNumber.visible, false);
  assert.equal(onePage.pages[0].pageNumber.placement, 'footer-end');
  assert.equal(onePage.pages[0].header.visible, true);
  assert.equal(onePage.pages[0].border.width, 2);

  const multiplePages = createTemplateAwareColumnLayout({
    columns: [{ id: 'main', blocks: [{ id: 'a', height: 700 }, { id: 'b', height: 700 }] }],
    page: { width: 800, height: 1000, margins: 40 },
    capabilities
  });
  assert.equal(multiplePages.pageCount, 2);
  assert.equal(multiplePages.pages.every(item => item.pageNumber.visible), true);
});

test('supported decorations require complete measured geometry and placement', () => {
  assert.throws(() => normalizeTemplatePageDecorations({
    pageDecorations: { pageNumbers: { supported: true } }
  }), /valid placement/);
  assert.throws(() => normalizeTemplatePageDecorations({
    pageDecorations: { header: { supported: true, height: 0 } }
  }), /positive measured height/);
  assert.throws(() => normalizeTemplatePageDecorations({
    pageDecorations: { border: { supported: true, width: 0 } }
  }), /positive border width/);
});

test('duplicate spatial column identifiers are rejected', () => {
  assert.throws(() => createTemplateAwareColumnLayout({
    columns: [
      { id: 'main', blocks: [] },
      { id: 'main', blocks: [] }
    ],
    page: { width: 800, height: 1000, margins: 40 }
  }), /Duplicate template column id/);
});
