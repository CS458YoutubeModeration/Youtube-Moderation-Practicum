import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);
const THEME_STORAGE_KEY = "channelside-theme";

function getSavedTheme() {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);

    return ["system", "light", "dark"].includes(savedTheme)
        ? savedTheme
        : "system";
}

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(getSavedTheme);

    const [systemTheme, setSystemTheme] = useState(() =>
        window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    );

    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

        const handleSystemThemeChange = (event) => {
            setSystemTheme(event.matches ? "dark" : "light");
        };

        mediaQuery.addEventListener("change", handleSystemThemeChange);

        return () => {
            mediaQuery.removeEventListener("change", handleSystemThemeChange);
        };
    }, []);

    const activeTheme = theme === "system" ? systemTheme : theme;

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", activeTheme);
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }, [theme, activeTheme]);

    return (
        <ThemeContext.Provider value={{ theme, setTheme, activeTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);

    if (!context) {
        throw new Error("useTheme must be used within a ThemeProvider");
    }

    return context;
}
