// src/layouts/AppLayout.jsx
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar'
import Scrollbar from "../components/Scrollbar";
import ScrollToTop from "../components/ScrollToTop"

function AppLayout() {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

    function toggleSidebar() {
        setSidebarCollapsed((previous) => !previous)
    }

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

            <main className="page-content">
                <Outlet />
            </main>

            <Scrollbar />
        </div>
    )
}

export default AppLayout