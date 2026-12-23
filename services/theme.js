import { useState } from 'react';
import { storage } from './storage.js';

export const savedTheme = () => storage.get('theme') || 'system';
export function applyTheme(theme = savedTheme()) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

export function useTheme() {
  const [theme, set] = useState(savedTheme);
  return [theme, (t) => { storage.set('theme', t); applyTheme(t); set(t); }];
}
