import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import "./styles/style.css";

import AppLayout from './layouts/AppLayout'

import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Comments from './pages/Comments'
import Channels from './pages/Channels'
import UserProfile from './pages/UserProfile'
import Users from './pages/UserManagement'
import Videos from './pages/VideoManagement'
import TestPage from './pages/TestPage'
import Statistics from './pages/Statistics'
import Settings from './pages/Settings';
function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Pages without the application navbar */}
                
                <Route path="/login" element={<Login />} />

                {/* Pages using the application layout */}
                <Route element={<AppLayout />}>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/comments" element={<Comments />} />
                    <Route path="/channels" element={<Channels />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/users" element={<Users />} />
                    <Route path="/videos" element={<Videos />} />
                    <Route path="/test" element={<TestPage />} />
                    <Route path="/Statistics" element={<Statistics />} />
                </Route>
            </Routes>
        </BrowserRouter>
    )
}

export default App