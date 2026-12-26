// Small DOM and storage helpers shared by every module.

export const $ = (id) => document.getElementById(id);
export const root = document.documentElement;
export const body = document.body;

/** localStorage that never throws (private mode, file:// quirks, etc). */
export function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch (e) { /* storage unavailable: settings just won't persist */ }
}

export const setState = (s) => { body.dataset.state = s; };

// Resolves a CSS custom property to a computed colour.
const probe = document.createElement('i');
probe.style.display = 'none';
document.body.appendChild(probe);
export const css = (name) => {
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
};
