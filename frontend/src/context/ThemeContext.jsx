/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  // themeMode can be: 'system' | 'light' | 'dark'
  // Default is 'system' to automatically respect OS preferences
  const [themeMode, setThemeModeState] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedMode = localStorage.getItem('cipher_theme_mode');
        if (storedMode === 'system' || storedMode === 'light' || storedMode === 'dark') {
          return storedMode;
        }
        // Fallback to legacy key if it existed
        const legacyStored = localStorage.getItem('cipher_theme');
        if (legacyStored === 'light' || legacyStored === 'dark') {
          return legacyStored;
        }
      } catch (e) {
        // Fallback to system default
      }
    }
    return 'system';
  });

  // Dynamic system preference tracking
  const [systemIsDark, setSystemIsDark] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true; // Default fallback to dark
  });

  // Listen for real-time operating system preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (event) => {
      setSystemIsDark(event.matches);
    };

    // Sync initial state
    setSystemIsDark(mediaQuery.matches);

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    } else if (mediaQuery.addListener) {
      // Compatibility with older web engines
      mediaQuery.addListener(handleMediaChange);
      return () => mediaQuery.removeListener(handleMediaChange);
    }
  }, []);

  // Compute resolved active theme ('light' | 'dark')
  const resolvedTheme = useMemo(() => {
    if (themeMode === 'system') {
      return systemIsDark ? 'dark' : 'light';
    }
    return themeMode;
  }, [themeMode, systemIsDark]);

  // Apply classes and attributes to HTML document and body
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const body = document.body;

    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.setAttribute('data-theme', 'dark');
      if (body) {
        body.classList.add('dark');
        body.classList.remove('light');
      }
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      if (body) {
        body.classList.add('light');
        body.classList.remove('dark');
      }
    }
  }, [resolvedTheme]);

  // Update theme mode and persist to localStorage
  const setThemeMode = useCallback((newMode) => {
    if (newMode !== 'system' && newMode !== 'light' && newMode !== 'dark') return;
    setThemeModeState(newMode);
    try {
      localStorage.setItem('cipher_theme_mode', newMode);
      localStorage.setItem('cipher_theme', newMode === 'system' ? (systemIsDark ? 'dark' : 'light') : newMode);
    } catch (e) {
      // Local storage disabled or unavailable
    }
  }, [systemIsDark]);

  // Cycle through: system -> light -> dark -> system
  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      let nextMode;
      if (prev === 'system') {
        // Toggle from current system appearance to the opposite explicit mode
        nextMode = resolvedTheme === 'dark' ? 'light' : 'dark';
      } else if (prev === 'light') {
        nextMode = 'dark';
      } else if (prev === 'dark') {
        nextMode = 'system';
      } else {
        nextMode = 'system';
      }

      try {
        localStorage.setItem('cipher_theme_mode', nextMode);
        localStorage.setItem('cipher_theme', nextMode === 'system' ? (systemIsDark ? 'dark' : 'light') : nextMode);
      } catch (e) {
        // Local storage disabled or unavailable
      }
      return nextMode;
    });
  }, [resolvedTheme, systemIsDark]);

  const isDark = resolvedTheme === 'dark';

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedTheme,
        resolvedTheme,
        themeMode,
        setThemeMode,
        toggleTheme,
        isDark,
        systemIsDark,
        setTheme: (t) => setThemeMode(t),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default ThemeProvider;
