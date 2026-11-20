import { createContext, useContext, useState, useEffect } from 'react';
import { setNativeTheme } from '../utils/nativeBridge';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('boxy-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* storage blocked */ }
    return 'dark';
  });

  useEffect(() => {
    try { localStorage.setItem('boxy-theme', theme); } catch { /* storage blocked */ }
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      document.body.classList.add('dark');
    } else {
      root.classList.remove('dark');
      document.body.classList.remove('dark');
    }
    // Keep the phone's status bar / navigation bar icons readable.
    setNativeTheme(theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
