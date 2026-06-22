import React, { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';

const ProtectedRoute = ({ allowedRoles }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState(null);

    useEffect(() => {
        const checkAuth = async () => {
            // 1. Get token from localStorage
            const token = localStorage.getItem('token');
            const role = localStorage.getItem('role');

            if (token) {
                setIsAuthenticated(true);
                setUserRole(role);
            } else {
                setIsAuthenticated(false);
            }
            setLoading(false);
        };

        checkAuth();
    }, []);

    if (loading) {
        // You can replace this with a loading spinner
        return <div>Loading...</div>;
    }

    // 1. If not authenticated, redirect to login
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    // 2. If authenticated but role not allowed, redirect to unauthorized or home
    if (allowedRoles && !allowedRoles.includes(userRole)) {
        // Redirect to login is safer, or a specific unauthorized page
        return <Navigate to="/login" replace />;
    }

    // 3. If authenticated and authorized, render children
    return <Outlet />;
};

export default ProtectedRoute;
