import { createContext, useContext, useEffect, useState } from 'react';

const defaultTheme = { isDarkMode: false, toggleTheme: () => {} };
const ThemeContext = createContext(defaultTheme);

export function ThemeProvider({ children }) {
    // Default to light mode unless the user explicitly chose dark mode.
    const [isDarkMode, setIsDarkMode] = useState(() => {
        try {
            const stored = localStorage.getItem('theme');
            return stored ? stored === 'dark' : false;
        } catch (_) {
            return false;
        }
    });

    useEffect(() => {
        const root = document.documentElement;
        if (isDarkMode) {
            root.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            root.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [isDarkMode]);

    const toggleTheme = () => setIsDarkMode(prev => !prev);

    return (
        <ThemeContext.Provider value={{ isDarkMode, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => {
    const context = useContext(ThemeContext);
    return context || defaultTheme;
};

