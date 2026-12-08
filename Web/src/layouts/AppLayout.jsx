// src/layouts/AppLayout.jsx
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from '../components/Navbar'
import Scrollbar from "../components/Scrollbar";
import ScrollToTop from "../components/ScrollToTop"

// At this width and below the sidebar slides over the page instead of
// pushing it aside. Keep in sync with the 760px rule in Navbar.css.
const NARROW_SCREEN_QUERY = '(max-width: 760px)'

function isNarrowScreen() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(NARROW_SCREEN_QUERY).matches
    )
}

function AppLayout() {
    // Phones start with the menu closed so it doesn't cover the page.
    const [sidebarCollapsed, setSidebarCollapsed] = useState(isNarrowScreen)
    const location = useLocation()

    function toggleSidebar() {
        setSidebarCollapsed((previous) => !previous)
    }

    function closeSidebar() {
        setSidebarCollapsed(true)
    }

    // On phones, close the menu after picking a page.
    useEffect(() => {
        if (isNarrowScreen()) {
            setSidebarCollapsed(true)
        }
    }, [location.pathname])

    // Escape closes the slide-over menu on phones.
    useEffect(() => {
        if (sidebarCollapsed) {
            return undefined
        }

        function handleKeyDown(event) {
            if (event.key === 'Escape' && isNarrowScreen()) {
                setSidebarCollapsed(true)
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [sidebarCollapsed])

    return (
        <div
            className={`app-shell ${
                sidebarCollapsed ? 'sidebar-collapsed' : ''
            }`}
        >
            <ScrollToTop />
            <Navbar
                sidebarCollapsed={sidebarCollapsed}
                toggleSidebar={toggleSidebar}
            />

            {!sidebarCollapsed && (
                <button
                    type="button"
                    className="sidebar-backdrop"
                    aria-label="Close menu"
                    tabIndex={-1}
                    onClick={closeSidebar}
                />
            )}

            <main className="page-content">
                <Outlet />
            </main>

            <Scrollbar />
        </div>
    )
}

export default AppLayout
