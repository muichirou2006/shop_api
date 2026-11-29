(function () {
  'use strict';

  const H = window.AdminHelpers;
  const API = '/api/v1';
  const PAGE_SIZE = 10;

  const state = {
    key: sessionStorage.getItem('adminKey') || '',
    categories: [],
    page: 1,
    totalPages: 1,
    q: '',
    category: '',
  };

  // The product being edited in the dialog.
  const form = { id: null, images: [], rows: [] };

  // ---------- tiny DOM helpers (text is always set with textContent, never innerHTML) ----------
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (name === 'class') node.className = value;
      else if (name === 'text') node.textContent = value;
      else if (name.startsWith('on')) node.addEventListener(name.slice(2).toLowerCase(), value);
      else node.setAttribute(name, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function toast(message, type) {
    const node = h('div', { class: `toast ${type || ''}`, text: message });
    $('#toasts').append(node);
    setTimeout(() => node.remove(), 3800);
  }

  function describe(err) {
    const details = (err.details || []).map((d) => `${d.field ? d.field + ': ' : ''}${d.message}`);
    return [err.message, ...details].filter(Boolean).join(' — ');
  }

  function openDialog(dialog) {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function setMessage(node, text) {
    node.textContent = text || '';
    node.classList.toggle('hidden', !text);
  }

  // ---------- API ----------
  async function api(path, options) {
    const { method = 'GET', body, form: formData } = options || {};
    const headers = { 'x-api-key': state.key };
    let payload;
    if (formData) {
      payload = formData;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(API + path, { method, headers, body: payload });
    } catch {
      throw new Error('Cannot reach the server. Is the API running?');
    }

    if (res.status === 204) return null;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error((json.error && json.error.message) || `Request failed (${res.status})`);
      err.status = res.status;
      err.details = (json.error && json.error.details) || [];
      if (res.status === 401) showLogin();
      throw err;
    }
    return json;
  }

  // ---------- login / navigation ----------
  function showLogin() {
    state.key = '';
    sessionStorage.removeItem('adminKey');
    $('#appView').classList.add('hidden');
    $('#loginView').classList.remove('hidden');
  }

  async function showApp() {
    $('#loginView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    await loadCategories();
    showView('dashboard');
  }

  const VIEWS = ['dashboard', 'products', 'categories'];

  function showView(name) {
    VIEWS.forEach((v) => $(`#view-${v}`).classList.toggle('hidden', v !== name));
    $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'dashboard') loadDashboard();
    if (name === 'products') loadProducts();
    if (name === 'categories') loadCategories().then(renderCategories).catch((e) => toast(describe(e), 'err'));
  }

  // ---------- categories ----------
  async function loadCategories() {
    const { data } = await api('/categories');
    state.categories = data;
    fillFilterSelect();
  }

  function fillFilterSelect() {
    const select = $('#categoryFilter');
    select.replaceChildren(h('option', { value: '', text: 'All categories' }));
    for (const parent of state.categories) {
      select.append(h('option', { value: parent.slug, text: `${parent.name} (${parent.product_count})` }));
      for (const child of parent.children) {
        select.append(h('option', { value: child.slug, text: `   – ${child.name} (${child.product_count})` }));
      }
    }
    select.value = state.category;
  }

  function fillProductCategorySelect(selectedId) {
    const select = $('#pCategory');
    const option = (c) => h('option', { value: String(c.id), text: c.name });
    select.replaceChildren(h('option', { value: '', text: 'Select a category…' }));
    for (const parent of state.categories) {
      if (parent.children.length === 0) {
        select.append(option(parent));
      } else {
        select.append(h('optgroup', { label: parent.name }, parent.children.map(option)));
      }
    }
    select.value = selectedId ? String(selectedId) : '';
  }

  function fillParentSelect(selectedId) {
    const select = $('#cParent');
    select.replaceChildren(h('option', { value: '', text: '— Top-level category —' }));
    for (const parent of state.categories) {
      select.append(h('option', { value: String(parent.id), text: parent.name }));
    }
    select.value = selectedId ? String(selectedId) : '';
  }

  function renderCategories() {
    const root = $('#categoriesList');
    root.replaceChildren();
    if (state.categories.length === 0) {
      root.append(h('div', { class: 'empty', text: 'No categories yet. Add your first one.' }));
      return;
    }

    for (const parent of state.categories) {
      root.append(
        h('div', { class: 'cat' },
          h('div', { class: 'cat-head' },
            h('div', {}, h('strong', { text: parent.name }), h('span', { class: 'muted small', text: `  ·  ${parent.product_count} products` })),
            h('div', { class: 'actions' },
              h('button', { class: 'btn small', onClick: () => openCategoryDialog(parent.id) }, '+ Subcategory'),
              h('button', { class: 'btn small', onClick: () => renameCategory(parent) }, 'Rename'),
              h('button', { class: 'btn small danger', onClick: () => deleteCategory(parent) }, 'Delete'),
            ),
          ),
          parent.children.length > 0 &&
            h('ul', { class: 'cat-children' },
              parent.children.map((child) =>
                h('li', {},
                  h('span', {}, child.name, h('span', { class: 'muted small', text: `  ·  ${child.product_count} products` })),
                  h('span', { class: 'actions' },
                    h('button', { class: 'btn small', onClick: () => renameCategory(child) }, 'Rename'),
                    h('button', { class: 'btn small danger', onClick: () => deleteCategory(child) }, 'Delete'),
                  ),
                ),
              ),
            ),
        ),
      );
    }
  }

  function openCategoryDialog(parentId) {
    $('#cName').value = '';
    fillParentSelect(parentId);
    setMessage($('#categoryError'), '');
    openDialog($('#categoryDialog'));
    $('#cName').focus();
  }

  async function saveCategory(event) {
    event.preventDefault();
    const name = $('#cName').value.trim();
    const parentValue = $('#cParent').value;
    if (name.length < 2) return setMessage($('#categoryError'), 'Enter a category name (at least 2 letters).');

    try {
      await api('/categories', { method: 'POST', body: { name, parent_id: parentValue ? Number(parentValue) : null } });
      closeDialog($('#categoryDialog'));
      toast('Category added');
      await loadCategories();
      renderCategories();
    } catch (err) {
      setMessage($('#categoryError'), describe(err));
    }
  }

  async function refreshCategoriesView() {
    await loadCategories();
    renderCategories();
  }

  async function renameCategory(category) {
    const name = (window.prompt('New name', category.name) || '').trim();
    if (!name || name === category.name) return;
    try {
      await api(`/categories/${category.id}`, { method: 'PATCH', body: { name } });
      toast('Category renamed');
      await refreshCategoriesView();
    } catch (err) {
      toast(describe(err), 'err');
    }
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete the category "${category.name}"?`)) return;
    try {
      await api(`/categories/${category.id}`, { method: 'DELETE' });
      toast('Category deleted');
      await refreshCategoriesView();
    } catch (err) {
      toast(describe(err), 'err');
    }
  }

  // ---------- dashboard ----------
  const statCard = (label, value, tone) =>
    h('div', { class: `stat ${tone || ''}` }, h('div', { class: 'label', text: label }), h('div', { class: 'value', text: String(value) }));

  const panel = (title, content) => h('div', { class: 'panel' }, h('h3', { text: title }), content);

  function barChart(rows) {
    if (rows.length === 0) return h('p', { class: 'muted', text: 'No products yet.' });
    const max = Math.max(...rows.map((r) => r.count), 1);
    return h('div', {}, rows.map((row) => {
      const fill = h('div', { class: 'bar-fill' });
      fill.style.setProperty('width', `${Math.max(4, (row.count / max) * 100)}%`);
      return h('div', { class: 'bar-row' }, h('span', { text: row.name }), h('div', { class: 'bar-track' }, fill), h('strong', { text: row.count }));
    }));
  }

  function stockBadge(product) {
    if (product.status === 'out_of_stock' || product.stock === 0) return h('span', { class: 'badge out', text: 'Out of stock' });
    if (product.stock <= 5) return h('span', { class: 'badge low', text: `${product.stock} left` });
    return h('span', { class: 'badge', text: `${product.stock} in stock` });
  }

  async function loadDashboard() {
    const root = $('#view-dashboard');
    root.replaceChildren(h('h1', { text: 'Dashboard' }), h('p', { class: 'muted', text: 'Loading…' }));
    try {
      const { data: s } = await api('/admin/stats');

      const lowStock = s.low_stock_items.length === 0
        ? h('p', { class: 'muted', text: 'Everything is well stocked.' })
        : h('div', {}, s.low_stock_items.map((item) =>
            h('div', { class: 'list-row' },
              h('button', { class: 'link', onClick: () => editProductById(item.id) }, item.title),
              stockBadge(item),
            )));

      const recent = h('div', {}, s.recent_products.map((item) =>
        h('div', { class: 'list-row' },
          h('button', { class: 'link', onClick: () => editProductById(item.id) }, item.title),
          h('span', { class: 'muted', text: H.formatMoney(item.discount_price || item.price) }),
        )));

      root.replaceChildren(
        h('h1', { text: 'Dashboard' }),
        h('div', { class: 'cards' },
          statCard('Products', s.products),
          statCard('Active', s.active, 'good'),
          statCard('Out of stock', s.out_of_stock, s.out_of_stock ? 'bad' : ''),
          statCard(`Low stock (≤ ${s.low_stock_limit})`, s.low_stock, s.low_stock ? 'warn' : ''),
          statCard('Units in stock', s.units_in_stock.toLocaleString('en-US')),
          statCard('Inventory value', H.formatMoney(s.inventory_value)),
          statCard('Categories', s.categories),
        ),
        h('div', { class: 'grid2' },
          panel('Products by category', barChart(s.by_category)),
          panel('Needs restocking', lowStock),
        ),
        h('div', { class: 'grid2' },
          panel('Recently added', recent),
          panel('Sales', h('p', { class: 'muted', text: 'Sales numbers will appear here once orders are saved in the backend. Orders are not built yet.' })),
        ),
      );
    } catch (err) {
      root.replaceChildren(h('h1', { text: 'Dashboard' }), h('p', { class: 'error', text: describe(err) }));
    }
  }

  // ---------- products list ----------
  function thumb(url) {
    if (!url) return h('div', { class: 'noimg' });
    const img = h('img', { class: 'thumb', alt: '', loading: 'lazy', src: H.toDisplayImage(url, location.origin) });
    img.addEventListener('error', () => img.classList.add('broken'));
    return img;
  }

  async function loadProducts() {
    const body = $('#productsBody');
    const params = new URLSearchParams({ page: state.page, limit: PAGE_SIZE, sort: 'newest' });
    if (state.q) params.set('q', state.q);
    if (state.category) params.set('category', state.category);

    try {
      const { data, meta } = await api(`/products?${params}`);
      if (data.length === 0 && meta.page > 1) {
        state.page = Math.max(1, meta.total_pages);
        return loadProducts();
      }
      state.totalPages = Math.max(1, meta.total_pages);

      body.replaceChildren(
        ...(data.length === 0
          ? [h('tr', {}, h('td', { colspan: '6' }, h('div', { class: 'empty', text: 'No products found.' })))]
          : data.map((p) =>
              h('tr', {},
                h('td', {}, thumb(p.images[0])),
                h('td', {}, h('div', { class: 'title', text: p.title }), h('div', { class: 'muted small', text: p.brand })),
                h('td', { text: p.category.name }),
                h('td', {},
                  h('div', { text: H.formatMoney(p.discount_price || p.price) }),
                  p.discount_price && h('div', { class: 'strike', text: H.formatMoney(p.price) }),
                ),
                h('td', {}, stockBadge(p)),
                h('td', {}, h('div', { class: 'actions' },
                  h('button', { class: 'btn small', onClick: () => openProductDialog(p) }, 'Edit'),
                  h('button', { class: 'btn small danger', onClick: () => deleteProduct(p) }, 'Delete'),
                )),
              ),
            )),
      );

      $('#pageInfo').textContent = `Page ${meta.page} of ${state.totalPages}  ·  ${meta.total} products`;
      $('#prevPage').disabled = meta.page <= 1;
      $('#nextPage').disabled = meta.page >= state.totalPages;
    } catch (err) {
      body.replaceChildren(h('tr', {}, h('td', { colspan: '6' }, h('div', { class: 'error', text: describe(err) }))));
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete "${product.title}"? This cannot be undone.`)) return;
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      toast('Product deleted');
      await Promise.all([loadCategories(), loadProducts()]);
    } catch (err) {
      toast(describe(err), 'err');
    }
  }

  async function editProductById(id) {
    try {
      const { data } = await api(`/products/${id}`);
      showView('products');
      openProductDialog(data);
    } catch (err) {
      toast(describe(err), 'err');
    }
  }

  // ---------- product dialog ----------
  function renderImages() {
    const list = $('#imageList');
    list.replaceChildren(
      ...form.images.map((url, index) => {
        const remove = h('button', {
          class: 'remove', type: 'button', title: 'Remove photo',
          onClick: () => { form.images.splice(index, 1); renderImages(); },
        }, '×');
        return h('div', { class: 'img-item' }, thumb(url), remove, index === 0 && h('span', { class: 'main', text: 'Main' }));
      }),
    );
  }

  function renderAttributes() {
    const list = $('#attrList');
    list.replaceChildren(
      ...form.rows.map((row, index) => {
        const key = h('input', { type: 'text', placeholder: 'Name, e.g. color', value: row.key });
        const value = h('input', { type: 'text', placeholder: 'Value, e.g. Black, Silver', value: row.value });
        key.addEventListener('input', () => { row.key = key.value; });
        value.addEventListener('input', () => { row.value = value.value; });
        const remove = h('button', {
          class: 'btn small', type: 'button', title: 'Remove',
          onClick: () => { form.rows.splice(index, 1); renderAttributes(); },
        }, '×');
        return h('div', { class: 'attr-row' }, key, value, remove);
      }),
    );
  }

  function openProductDialog(product) {
    const isEdit = Boolean(product);
    $('#productDialogTitle').textContent = isEdit ? 'Edit product' : 'Add product';
    form.id = isEdit ? product.id : null;

    $('#pTitle').value = isEdit ? product.title : '';
    $('#pDescription').value = isEdit ? product.description : '';
    $('#pPrice').value = isEdit ? product.price : '';
    $('#pDiscount').value = isEdit && product.discount_price ? product.discount_price : '';
    $('#pStock').value = isEdit ? product.stock : 0;
    $('#pBrand').value = isEdit ? product.brand : '';
    fillProductCategorySelect(isEdit ? product.category.id : '');

    form.images = isEdit ? product.images.map((u) => H.toStoredImage(u, location.origin)) : [];
    form.rows = isEdit ? H.attributesToRows(product.attributes) : [];
    renderImages();
    renderAttributes();
    setMessage($('#formError'), '');
    openDialog($('#productDialog'));
  }

  async function uploadFiles(files) {
    for (const file of files) {
      try {
        const data = new FormData();
        data.append('image', file);
        const { data: saved } = await api('/admin/upload', { method: 'POST', form: data });
        form.images.push(saved.path);
        renderImages();
      } catch (err) {
        setMessage($('#formError'), `${file.name}: ${describe(err)}`);
      }
    }
  }

  function addImageUrl() {
    const input = $('#imageUrlInput');
    const url = input.value.trim();
    if (!url) return;
    if (!/^https?:\/\/\S+$/.test(url)) return setMessage($('#formError'), 'The image link must start with http:// or https://');
    form.images.push(H.toStoredImage(url, location.origin));
    input.value = '';
    setMessage($('#formError'), '');
    renderImages();
  }

  function readProductForm() {
    const title = $('#pTitle').value.trim();
    const description = $('#pDescription').value.trim();
    const price = Number($('#pPrice').value);
    const discountText = $('#pDiscount').value.trim();
    const discount = discountText === '' ? null : Number(discountText);
    const stock = Number($('#pStock').value === '' ? 0 : $('#pStock').value);
    const categoryId = Number($('#pCategory').value);

    if (title.length < 2) return { error: 'Enter the product title.' };
    if (!description) return { error: 'Enter a description.' };
    if (!(price > 0)) return { error: 'Enter a price greater than 0.' };
    if (discount !== null && !(discount > 0 && discount < price)) return { error: 'The discount price must be lower than the price.' };
    if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number (0 or more).' };
    if (!categoryId) return { error: 'Choose a category.' };

    return {
      payload: {
        title,
        description,
        price,
        discount_price: discount,
        category_id: categoryId,
        brand: $('#pBrand').value.trim(),
        stock,
        images: form.images,
        attributes: H.attributesFromRows(form.rows),
      },
    };
  }

  async function saveProduct(event) {
    event.preventDefault();
    const { payload, error } = readProductForm();
    if (error) return setMessage($('#formError'), error);

    const button = $('#saveProductBtn');
    button.disabled = true;
    try {
      if (form.id) await api(`/products/${form.id}`, { method: 'PATCH', body: payload });
      else await api('/products', { method: 'POST', body: payload });

      closeDialog($('#productDialog'));
      toast(form.id ? 'Product updated' : 'Product added');
      await Promise.all([loadCategories(), loadProducts()]);
      if (!$('#view-dashboard').classList.contains('hidden')) loadDashboard();
    } catch (err) {
      setMessage($('#formError'), describe(err));
    } finally {
      button.disabled = false;
    }
  }

  // ---------- wiring ----------
  function init() {
    $('#loginForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const key = $('#loginKey').value.trim();
      setMessage($('#loginError'), '');
      state.key = key;
      try {
        await api('/admin/stats');
        sessionStorage.setItem('adminKey', key);
        $('#loginKey').value = '';
        await showApp();
      } catch (err) {
        state.key = '';
        setMessage($('#loginError'), err.status === 401 ? 'Wrong admin key. Check ADMIN_API_KEY in your .env file.' : describe(err));
      }
    });

    $('#logoutBtn').addEventListener('click', showLogin);
    $$('#nav button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));

    $('#addProductBtn').addEventListener('click', () => openProductDialog(null));
    $('#addCategoryBtn').addEventListener('click', () => openCategoryDialog(''));
    $('#productForm').addEventListener('submit', saveProduct);
    $('#categoryForm').addEventListener('submit', saveCategory);
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => closeDialog($(`#${b.dataset.close}`))));

    $('#uploadInput').addEventListener('change', async (event) => {
      const files = Array.from(event.target.files);
      event.target.value = '';
      await uploadFiles(files);
    });
    $('#addImageUrlBtn').addEventListener('click', addImageUrl);
    $('#addAttrBtn').addEventListener('click', () => { form.rows.push({ key: '', value: '' }); renderAttributes(); });

    let searchTimer;
    $('#searchInput').addEventListener('input', (event) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { state.q = event.target.value.trim(); state.page = 1; loadProducts(); }, 350);
    });
    $('#categoryFilter').addEventListener('change', (event) => { state.category = event.target.value; state.page = 1; loadProducts(); });
    $('#prevPage').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; loadProducts(); } });
    $('#nextPage').addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; loadProducts(); } });

    if (state.key) showApp().catch(() => showLogin());
    else showLogin();
  }

  init();
})();