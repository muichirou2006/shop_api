// Small pure functions used by the dashboard (also unit-tested in Node).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdminHelpers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function parseScalar(text) {
    const t = String(text).trim();
    if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return t;
  }

  // "Black, Silver" -> ["Black","Silver"]   "256GB" -> "256GB"   "4500" -> 4500   "true" -> true
  function parseAttributeValue(text) {
    const items = String(text).split(',').map((s) => s.trim()).filter(Boolean).map(parseScalar);
    if (items.length === 0) return null;
    if (items.length === 1) return items[0];
    // The API only accepts text or numbers inside a list.
    return items.map((item) => (typeof item === 'boolean' ? String(item) : item));
  }

  function formatAttributeValue(value) {
    if (Array.isArray(value)) return value.join(', ');
    return String(value);
  }

  function attributesFromRows(rows) {
    const result = {};
    for (const row of rows) {
      const key = String(row.key || '').trim();
      const value = parseAttributeValue(row.value || '');
      if (key && value !== null) result[key] = value;
    }
    return result;
  }

  function attributesToRows(attributes) {
    return Object.entries(attributes || {}).map(([key, value]) => ({
      key,
      value: formatAttributeValue(value),
    }));
  }

  // The API returns full image URLs. Photos on this server are saved as "/images/x.jpg"
  // so they keep working for every device (emulator, phone...).
  function toStoredImage(url, origin) {
    return url.startsWith(origin + '/images/') ? url.slice(origin.length) : url;
  }

  function toDisplayImage(url, origin) {
    return url.startsWith('/') ? origin + url : url;
  }

  const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  function formatMoney(value) {
    return moneyFormat.format(Number(value) || 0);
  }

  return {
    parseAttributeValue,
    formatAttributeValue,
    attributesFromRows,
    attributesToRows,
    toStoredImage,
    toDisplayImage,
    formatMoney,
  };
});