import { createContext, useContext } from 'react';
export const light = {
  bg: '#f7f4eb', panel: '#fffdf7', ink: '#202d26', muted: '#53665b',
  line: '#dadfd3', accent: '#255844', onAccent: '#ffffff', tint: '#e2ebdf',
  warning: '#f3e2be', warningText: '#583d13',
};
export const dark: typeof light = {
  bg: '#151d18', panel: '#1e2821', ink: '#edf2e9', muted: '#b6c8ba',
  line: '#36483a', accent: '#aed4b8', onAccent: '#17281d', tint: '#25392e',
  warning: '#44341e', warningText: '#f7dbad',
};
export const Palette = createContext(light);
export const usePalette = () => useContext(Palette);
