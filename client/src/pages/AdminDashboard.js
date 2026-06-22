import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import './AdminDashboard.css';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

function AdminDashboard() {
    const navigate = useNavigate();

    // --- State ---
    const [activeTab, setActiveTab] = useState('summary');
    const [documents, setDocuments] = useState([]);
    const [users, setUsers] = useState([]);
    const [requestTab, setRequestTab] = useState('Pending');
    const [requestUsers, setRequestUsers] = useState([]);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterDate, setFilterDate] = useState('');

    // ✅ NEW: Expiry & Analytics Filters
    const [expiryFilter, setExpiryFilter] = useState('All');
    const [expirySearchTerm, setExpirySearchTerm] = useState('');
    const [expiryCategoryFilter, setExpiryCategoryFilter] = useState('All');
    const [expiryL1Filter, setExpiryL1Filter] = useState('All');
    const [expiryL2Filter, setExpiryL2Filter] = useState('All');
    const [expirySortOrder, setExpirySortOrder] = useState('asc');


    const [analyticsFilter, setAnalyticsFilter] = useState('Approver (L1)');
    const [timeRange, setTimeRange] = useState('month'); // ✅ NEW: 7d, month, year

    // AI Summary Modal State
    const [showSummaryModal, setShowSummaryModal] = useState(false);
    const [selectedSummary, setSelectedSummary] = useState('');

    const openSummaryModal = (summary) => {
        setSelectedSummary(summary || `
            <div class="ai-summary-empty">
                <i class="fas fa-robot"></i>
                <p>AI Analysis is being generated for this document. Please check back shortly.</p>
                <div class="ai-badge">PROCESSING</div>
            </div>
        `);
        setShowSummaryModal(true);
    };

    // Role Colors Utility
    const getRoleColor = (role) => {
        switch (role.toLowerCase()) {
            case 'admin': return '#7c3aed'; // Violet
            case 'approver': return '#f59e0b'; // Gold
            case 'reviewer': return '#3b82f6'; // Blue
            default: return '#64748b'; // Slate
        }
    };

    // Modals
    const [showUserModal, setShowUserModal] = useState(false);
    const [newUser, setNewUser] = useState({
        username: '', email: '', password: '', role: 'user', department: '', organization: ''
    });

    // --- Effects ---
    useEffect(() => {
        fetchDocuments();
        fetchUsers();
        fetchRequestUsers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // --- API Calls ---
    const fetchDocuments = async () => {
        try {
            const res = await axios.get('/api/documents/admin/all');
            setDocuments(res.data);
        } catch (err) { console.error("Docs fetch error", err); }
    };

    const fetchUsers = async () => {
        try {
            const res = await axios.get('/api/user/all-users');
            setUsers(res.data);
        } catch (err) { console.error("Users fetch error", err); }
    };

    const fetchRequestUsers = async (status = requestTab) => {
        try {
            const res = await axios.get(`/api/user/users-by-status?status=${status}`);
            setRequestUsers(res.data);
        } catch (err) { console.error("Error fetching requests", err); }
    };

    // --- Actions ---
    const handleApprove = async (userId) => {
        if (!window.confirm("Approve this user?")) return;
        try {
            await axios.post('/api/user/admin/approve-user', { userId });
            alert("User Approved & Email Sent!");
            fetchRequestUsers();
        } catch (err) { alert("Error approving user"); }
    };

    const handleReject = async (userId) => {
        if (!window.confirm("Reject this user?")) return;
        try {
            await axios.post('/api/user/admin/reject-user', { userId });
            alert("User Rejected.");
            fetchRequestUsers();
        } catch (err) { alert("Error rejecting user"); }
    };

    const deleteUser = async (id) => {
        if (!window.confirm("Delete this user?")) return;
        try {
            await axios.delete(`/api/user/delete/${id}`);
            fetchUsers();
            alert("User deleted");
        } catch (err) { alert("Failed to delete user"); }
    };

    const deleteDocument = async (id) => {
        if (!window.confirm("⚠️ WARNING: Permanently delete document?")) return;
        try {
            await axios.delete(`/api/documents/delete/${id}`);
            alert("Document deleted.");
            fetchDocuments();
        } catch (err) { alert("Delete failed"); }
    };

    const handleCreateUser = async () => {
        try {
            await axios.post('/api/user/create-user', newUser);
            alert("User created successfully");
            setShowUserModal(false);
            fetchUsers();
            setNewUser({ username: '', email: '', password: '', role: 'user', department: '', organization: '' });
        } catch (err) { alert("Failed to create user"); }
    };

    const handleRequestTabChange = (status) => {
        setRequestTab(status);
        fetchRequestUsers(status);
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    const handleManualNudge = async (docId, fileName, ownerEmail) => {
        try {
            await axios.post('/api/documents/manual-nudge', { docId });
            alert(`✅ Nudge email sent to ${ownerEmail} for "${fileName}"`);
        } catch (err) {
            console.error("Nudge Error:", err);
            alert("❌ Failed to send nudge email");
        }
    };

    // --- Helpers ---

    // ✅ NEW HELPER: Version Badge Logic (Vn En) - Aligned
    const renderVersionBadge = (doc) => {
        const v = doc.version || 1;
        const e = doc.extensionVersion || 0;
        const showV = v > 1;
        const showE = e > 0;

        if (!showV && !showE) return null;

        return (
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'nowrap', alignItems: 'center' }}>
                {showV && (
                    <span className="badge" style={{ background: '#4f46e5', color: 'white', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', fontWeight: '600' }}>
                        V{v}
                    </span>
                )}
                {showE && (
                    <span className="badge" style={{ background: '#ec4899', color: 'white', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', fontWeight: '600' }}>
                        E{e}
                    </span>
                )}
            </div>
        );
    };

    const getStatusBadge = (status, reason) => {
        const s = status || 'Pending';
        let color = 'pending';
        if (s === 'Approved') color = 'approved';
        if (s === 'Rejected' || s === 'Not Approved') color = 'rejected';

        return (
            <span
                className={`badge badge-${color}`}
                title={s === 'Rejected' || s === 'Not Approved' ? `Reason: ${reason}` : ''}
                style={{ cursor: s.includes('Not') ? 'help' : 'default' }}
            >
                {s}
            </span>
        );
    };

    const formatDate = (d) => d ? new Date(d).toLocaleDateString() : 'N/A';

    const getFilteredDocuments = () => {
        return documents.filter(doc => {
            const searchLower = searchTerm.toLowerCase();
            const matchesSearch = doc.fileName.toLowerCase().includes(searchLower) || doc.owner.toLowerCase().includes(searchLower);
            const matchesType = filterType ? (doc.documentType || 'General') === filterType : true;
            let matchesDate = true;
            if (filterDate) {
                const docDate = new Date(doc.createdAt).toISOString().split('T')[0];
                matchesDate = docDate === filterDate;
            }
            return matchesSearch && matchesType && matchesDate;
        });
    };

    const getFilteredAnalyticsDocs = () => {
        return documents.filter(doc => {
            // 1. Stage Filter (Determines WHICH docs are eligible for the current view)
            let eligibleForStage = true;
            if (analyticsFilter === 'Reviewer (L2)') {
                // To be in L2 view, doc MUST have passed L1 approval
                eligibleForStage = doc.status === 'Approved';
            }

            // 2. Time Range Filter
            let matchesTime = true;
            const now = new Date();
            const docDate = new Date(doc.createdAt);
            if (timeRange === '7d') matchesTime = (now - docDate) <= 7 * 24 * 60 * 60 * 1000;
            else if (timeRange === 'month') matchesTime = (now - docDate) <= 30 * 24 * 60 * 60 * 1000;
            else if (timeRange === 'year') matchesTime = (now - docDate) <= 365 * 24 * 60 * 60 * 1000;

            return eligibleForStage && matchesTime;
        });
    };

    const getPieData = () => {
        const docs = getFilteredAnalyticsDocs();
        const stats = { Success: 0, Rejected: 0, Pending: 0 };

        docs.forEach(d => {
            if (analyticsFilter === 'Reviewer (L2)') {
                // Track L2 Statuses (Server uses 'Approved' and 'Not Approved')
                if (d.reviewStatus === 'Approved') stats.Success++;
                else if (d.reviewStatus === 'Rejected' || d.reviewStatus === 'Not Approved') stats.Rejected++;
                else stats.Pending++;
            } else {
                // Track L1/Overall Statuses (Server uses 'Approved' and 'Not Approved/Rejected')
                if (d.status === 'Approved') stats.Success++;
                else if (d.status === 'Rejected' || d.status === 'Not Approved') stats.Rejected++;
                else stats.Pending++;
            }
        });

        const labels = ['Approved', 'Rejected', 'Pending'];
        return {
            labels: labels,
            datasets: [{ data: [stats.Success, stats.Rejected, stats.Pending], backgroundColor: ['#10b981', '#ef4444', '#f59e0b'] }]
        };
    };

    const getBarData = () => {
        const docs = getFilteredAnalyticsDocs();
        const typeCounts = { 'Contract': 0, 'Agreement': 0, 'NDA': 0, 'Other': 0 };

        docs.forEach(d => {
            const type = d.documentType || 'Other';
            if (typeCounts[type] !== undefined) typeCounts[type]++;
            else typeCounts['Other']++;
        });

        return {
            labels: Object.keys(typeCounts),
            datasets: [{ label: 'Documents', data: Object.values(typeCounts), backgroundColor: '#4f46e5' }]
        };
    };

    const getExpiringDocs = () => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return documents.filter(doc => {
            if (!doc.expiryDate) return false;
            const expiry = new Date(doc.expiryDate);
            const diffTime = expiry - today;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            // 1. Tab Filtering
            let matchesTab = true;
            if (expiryFilter === 'Expired') matchesTab = diffDays < 0;
            else if (expiryFilter === 'Soon') matchesTab = diffDays >= 0; // Show all future expiring docs
            else if (expiryFilter === 'All') matchesTab = true; // Show everything (expired + future)

            // 2. Search Filtering
            const searchLower = expirySearchTerm.toLowerCase();
            const matchesSearch = doc.fileName.toLowerCase().includes(searchLower) || doc.owner.toLowerCase().includes(searchLower);

            // 3. Category Filtering
            const docType = doc.documentType || 'Other';
            const matchesCategory = expiryCategoryFilter === 'All' || docType === expiryCategoryFilter;

            // 4. L1 Status Filtering
            const docL1Status = doc.status || 'Pending';
            const matchesL1 = expiryL1Filter === 'All' || docL1Status === expiryL1Filter;

            // 5. L2 Status Filtering
            const docL2Status = doc.reviewStatus || 'Pending';
            const matchesL2 = expiryL2Filter === 'All' || docL2Status === expiryL2Filter;

            return matchesTab && matchesSearch && matchesCategory && matchesL1 && matchesL2;
        }).sort((a, b) => {
            const dateA = new Date(a.expiryDate).getTime();
            const dateB = new Date(b.expiryDate).getTime();
            return expirySortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        });
    };

    return (
        <div className="admin-container">
            {/* SIDEBAR */}
            <aside className="admin-sidebar">
                <div>
                    <h2><i className="fas fa-shield-alt"></i> Admin Panel</h2>
                    <ul className="sidebar-menu">
                        <li><button className={activeTab === 'summary' ? 'active' : ''} onClick={() => setActiveTab('summary')}><i className="fas fa-tachometer-alt"></i> Overview</button></li>
                        <li><button className={activeTab === 'documents' ? 'active' : ''} onClick={() => setActiveTab('documents')}><i className="fas fa-file-contract"></i> Documents</button></li>
                        <li><button className={activeTab === 'expiry' ? 'active' : ''} onClick={() => setActiveTab('expiry')}><i className="fas fa-hourglass-end"></i> Expiry Docs</button></li>
                        <li><button className={activeTab === 'requests' ? 'active' : ''} onClick={() => { setActiveTab('requests'); fetchRequestUsers('Pending'); }}><i className="fas fa-user-clock"></i> Account Requests</button></li>
                        <li><button className={activeTab === 'users' ? 'active' : ''} onClick={() => setActiveTab('users')}><i className="fas fa-users"></i> User Mgmt</button></li>
                        <li><button className={activeTab === 'analytics' ? 'active' : ''} onClick={() => setActiveTab('analytics')}><i className="fas fa-chart-line"></i> Analytics</button></li>
                        <li><button className={activeTab === 'help' ? 'active' : ''} onClick={() => setActiveTab('help')}><i className="fas fa-question-circle"></i> Help</button></li>
                    </ul>
                </div>
                <div>
                    <ul className="sidebar-menu">
                        <li><button onClick={handleLogout} style={{ color: '#e74c3c' }}><i className="fas fa-sign-out-alt"></i> Logout</button></li>
                    </ul>
                </div>
            </aside>

            {/* MAIN CONTENT */}
            <main className="admin-content">

                {/* REQUESTS TAB */}
                {activeTab === 'requests' && (
                    <div className="admin-card">
                        <div className="card-header"><h3>Account Access Requests</h3></div>
                        <div className="status-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
                            {['Pending', 'Approved', 'Rejected'].map(status => (
                                <button
                                    key={status}
                                    onClick={() => handleRequestTabChange(status)}
                                    style={{
                                        padding: '8px 16px', border: 'none', borderRadius: '5px', cursor: 'pointer',
                                        backgroundColor: requestTab === status ? '#4a67f0' : '#e0e0e0',
                                        color: requestTab === status ? 'white' : 'black', fontWeight: 'bold'
                                    }}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>
                        <div className="table-responsive">
                            <table className="admin-table">
                                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Dept</th><th>Date</th>{requestTab === 'Pending' && <th>Actions</th>}</tr></thead>
                                <tbody>
                                    {requestUsers.length === 0 ? <tr><td colSpan="6">No {requestTab} requests.</td></tr> : requestUsers.map(u => (
                                        <tr key={u._id}>
                                            <td>{u.name}</td><td>{u.email}</td><td><span className="badge badge-info">{u.role}</span></td><td>{u.department}</td>
                                            <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                                            {requestTab === 'Pending' && (
                                                <td style={{ display: 'flex', gap: '10px' }}>
                                                    <button className="btn btn-sm btn-success" onClick={() => handleApprove(u._id)}><i className="fas fa-check"></i></button>
                                                    <button className="btn btn-sm btn-danger" onClick={() => handleReject(u._id)}><i className="fas fa-times"></i></button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* OVERVIEW TAB */}
                {activeTab === 'summary' && (
                    <div className="admin-content-inner">
                        <div className="stat-grid">
                            <div className="stat-card" style={{ borderLeft: '4px solid #4f46e5' }}>
                                <div className="stat-icon" style={{ background: '#4f46e5' }}><i className="fas fa-file-alt"></i></div>
                                <div><h3>{documents.length}</h3><p>Total Documents</p></div>
                            </div>
                            <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
                                <div className="stat-icon" style={{ background: '#10b981' }}><i className="fas fa-check-circle"></i></div>
                                <div><h3>{documents.filter(d => d.status === 'Approved').length}</h3><p>Approved Contracts</p></div>
                            </div>
                            <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                                <div className="stat-icon" style={{ background: '#f59e0b' }}><i className="fas fa-users"></i></div>
                                <div><h3>{users.length}</h3><p>Active Users</p></div>
                            </div>
                        </div>

                        <div className="dashboard-split">
                            {/* 🔴 EXPIRING SOON PANEL */}
                            <div className="admin-card clickable-panel"
                                style={{ borderTop: '4px solid #ef4444' }}
                                onClick={() => setActiveTab('expiry')}>
                                <div className="card-header">
                                    <h4 style={{ color: '#ef4444', margin: 0 }}>
                                        <i className="fas fa-clock"></i> Expiring Soon
                                    </h4>
                                </div>
                                <div className="table-responsive" style={{ marginTop: '15px' }}>
                                    <table className="admin-table">
                                        <thead><tr><th>File</th><th>Owner</th><th>Category</th><th>Days Left</th><th>Ver</th></tr></thead>
                                        <tbody>
                                            {documents.filter(doc => {
                                                if (!doc.expiryDate) return false;
                                                const diffDays = Math.ceil((new Date(doc.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
                                                return diffDays >= 0 && diffDays <= 7;
                                            }).length === 0 ? <tr><td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>No urgent expirations.</td></tr> :
                                                documents.filter(doc => {
                                                    if (!doc.expiryDate) return false;
                                                    const diffDays = Math.ceil((new Date(doc.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
                                                    return diffDays >= 0 && diffDays <= 7;
                                                }).slice(0, 5).map(doc => {
                                                    const diffDays = Math.ceil((new Date(doc.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
                                                    return (
                                                        <tr key={doc._id}>
                                                            <td>{doc.fileName.length > 25 ? doc.fileName.substring(0, 25) + '...' : doc.fileName}</td>
                                                            <td>{doc.owner.split('@')[0]}</td>
                                                            <td><span className="badge" style={{ background: '#e2e6ea', color: '#333' }}>{doc.documentType || 'General'}</span></td>
                                                            <td>{diffDays === 0 ? <span style={{ color: '#ef4444', fontWeight: 'bold' }}>Today</span> : <span style={{ color: '#f59e0b', fontWeight: 'bold' }}>{diffDays} days</span>}</td>
                                                            <td>{renderVersionBadge(doc) || '-'}</td>
                                                        </tr>
                                                    );
                                                })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 🔵 RECENT ACTIVITY PANEL */}
                            <div className="admin-card clickable-panel"
                                style={{ borderTop: '4px solid #4f46e5' }}
                                onClick={() => setActiveTab('documents')}>
                                <div className="card-header">
                                    <h4 style={{ color: '#4f46e5', margin: 0 }}>
                                        <i className="fas fa-stream"></i> Recent Activity
                                    </h4>
                                    <button className="btn btn-primary btn-sm" onClick={(e) => { e.stopPropagation(); fetchDocuments(); }}><i className="fas fa-sync"></i></button>
                                </div>
                                <div className="table-responsive" style={{ marginTop: '15px' }}>
                                    <table className="admin-table">
                                        <thead><tr><th>File</th><th>Owner</th><th>Category</th><th>Date</th><th>Ver</th><th>Status</th></tr></thead>
                                        <tbody>
                                            {documents.slice(0, 5).map(doc => (
                                                <tr key={doc._id}>
                                                    <td>{doc.fileName.length > 25 ? doc.fileName.substring(0, 25) + '...' : doc.fileName}</td>
                                                    <td>{doc.owner.split('@')[0]}</td>
                                                    <td><span className="badge" style={{ background: '#e2e6ea', color: '#333' }}>{doc.documentType || 'General'}</span></td>
                                                    <td>{formatDate(doc.createdAt)}</td>
                                                    <td>{renderVersionBadge(doc) || '-'}</td>
                                                    <td>{getStatusBadge(doc.status)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* DOCUMENTS TAB */}
                {activeTab === 'documents' && (
                    <div className="admin-card">
                        <div className="card-header"><h3>All Documents Repository</h3><button className="btn btn-primary" onClick={fetchDocuments}><i className="fas fa-sync"></i></button></div>

                        <div className="filter-bar" style={{ display: 'flex', gap: '15px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', marginBottom: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1 }}><input type="text" placeholder="Search..." className="form-control" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} style={{ width: '100%' }} /></div>
                            <div><select className="form-control" value={filterType} onChange={(e) => setFilterType(e.target.value)}><option value="">All Types</option><option value="Contract">Contract</option><option value="Agreement">Agreement</option><option value="Invoice">Invoice</option><option value="NDA">NDA</option></select></div>
                            <div><input type="date" className="form-control" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} /></div>
                            <button className="btn btn-sm btn-secondary" onClick={() => { setSearchTerm(''); setFilterType(''); setFilterDate('') }}>Clear</button>
                        </div>

                        <div className="table-wrapper">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th>Document Name</th>
                                        <th>Ver</th> {/* ✅ ADDED COLUMN */}
                                        <th>Owner</th>
                                        <th>Type</th>
                                        <th>Upload Date</th>
                                        <th>L1 Status</th>
                                        <th>Approved By</th>
                                        <th>L1 Approved At</th>
                                        <th>Review Status</th>
                                        <th>Reviewed By</th>
                                        <th>L2 Reviewed At</th>
                                        <th>AI Summary</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {getFilteredDocuments().map(doc => (
                                        <tr key={doc._id}>
                                            <td>{doc.fileName}</td>
                                            {/* ✅ SHOW VERSION BADGE */}
                                            <td>{renderVersionBadge(doc) || '-'}</td>
                                            <td>{doc.owner}</td>
                                            <td><span className="badge" style={{ background: '#e2e6ea', color: '#333' }}>{doc.documentType || 'General'}</span></td>
                                            <td>{formatDate(doc.createdAt)}</td>
                                            <td>{getStatusBadge(doc.status, doc.rejectionReason)}</td>
                                            <td>{doc.approver || <span style={{ color: '#999' }}>-</span>}</td>
                                            <td style={{ fontSize: '0.85rem', color: '#555' }}>{doc.l1ApprovedAt ? new Date(doc.l1ApprovedAt).toLocaleString() : '-'}</td>
                                            <td>{(doc.status === 'Rejected' || doc.status === 'Not Approved') ? <span style={{ color: '#999' }}>-</span> : getStatusBadge(doc.reviewStatus, doc.rejectionReason)}</td>
                                            <td>{doc.reviewer || <span style={{ color: '#999' }}>-</span>}</td>
                                            <td style={{ fontSize: '0.85rem', color: '#555' }}>{doc.l2ReviewedAt ? new Date(doc.l2ReviewedAt).toLocaleString() : '-'}</td>
                                            <td>
                                                <button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}>
                                                    <i className="fas fa-robot"></i> Summary
                                                </button>
                                            </td>
                                            <td style={{ display: 'flex', gap: '5px' }}>
                                                <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="btn btn-sm btn-info" title="View"><i className="fas fa-eye"></i></a>
                                                <button className="btn btn-sm btn-danger" onClick={() => deleteDocument(doc._id)} title="Delete"><i className="fas fa-trash-alt"></i></button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* EXPIRY TAB */}
                {activeTab === 'expiry' && (
                    <div className="admin-card">
                        <div className="card-header">
                            <h3 style={{ color: '#dc3545' }}><i className="fas fa-history"></i> Expiry Management</h3>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <input
                                    type="text"
                                    placeholder="Find by name/owner..."
                                    className="form-control"
                                    style={{ width: '200px', padding: '5px 10px' }}
                                    value={expirySearchTerm}
                                    onChange={(e) => setExpirySearchTerm(e.target.value)}
                                />
                                <button className="btn btn-primary btn-sm" onClick={fetchDocuments}><i className="fas fa-sync"></i></button>
                            </div>
                        </div>

                        {/* ✅ SUB-TABS AND FILTERS FOR EXPIRY */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '20px' }}>
                            <div className="expiry-tabs" style={{ display: 'flex', gap: '10px', margin: 0 }}>
                                {['All', 'Expired', 'Soon'].map(tab => (
                                    <button
                                        key={tab}
                                        className={`sub-tab ${expiryFilter === tab ? 'active' : ''}`}
                                        onClick={() => setExpiryFilter(tab)}
                                    >
                                        {tab === 'Soon' ? 'Expiring Soon' : tab}
                                    </button>
                                ))}
                            </div>

                            <div className="filter-bar" style={{ display: 'flex', gap: '15px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Category:</label>
                                    <select className="form-control" value={expiryCategoryFilter} onChange={(e) => setExpiryCategoryFilter(e.target.value)} style={{ width: '130px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All Categories</option>
                                        <option value="Contract">Contracts</option>
                                        <option value="Agreement">Agreements</option>
                                        <option value="Invoice">Invoices</option>
                                        <option value="NDA">NDAs</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L1 Status:</label>
                                    <select className="form-control" value={expiryL1Filter} onChange={(e) => setExpiryL1Filter(e.target.value)} style={{ width: '120px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Pending">Pending</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Rejected">Rejected</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L2 Status:</label>
                                    <select className="form-control" value={expiryL2Filter} onChange={(e) => setExpiryL2Filter(e.target.value)} style={{ width: '120px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Pending">Pending</option>
                                        <option value="Reviewed">Reviewed</option>
                                        <option value="Rejected">Rejected</option>
                                        <option value="Not Approved">Not Approved</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>Sort Expiry:</label>
                                    <select className="form-control" value={expirySortOrder} onChange={(e) => setExpirySortOrder(e.target.value)} style={{ width: '130px', margin: 0, padding: '6px 10px' }}>
                                        <option value="asc">Ascending</option>
                                        <option value="desc">Descending</option>
                                    </select>
                                </div>
                                <button
                                    className="btn-reset-filters"
                                    onClick={() => {
                                        setExpirySearchTerm("");
                                        setExpiryCategoryFilter("All");
                                        setExpiryL1Filter("All");
                                        setExpiryL2Filter("All");
                                        setExpiryFilter("All");
                                        setExpirySortOrder("asc");
                                    }}
                                    style={{ marginLeft: 'auto', background: '#f1f5f9', border: '1px solid #e2e8f0', padding: '6px 12px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '600', color: '#64748b', cursor: 'pointer' }}
                                >
                                    <i className="fas fa-sync-alt"></i> Reset
                                </button>
                            </div>
                        </div>

                        <div className="table-responsive">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th>Document</th>
                                        <th>Owner</th>
                                        <th>Expiry Date</th>
                                        <th>Ver</th>
                                        <th>Status</th>
                                        <th>Countdown</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {getExpiringDocs().length === 0 ? <tr><td colSpan="7" style={{ textAlign: 'center', padding: '20px' }}>No documents matching your filters.</td></tr> :
                                        getExpiringDocs().map(doc => {
                                            const diffDays = Math.ceil((new Date(doc.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
                                            const isExpired = diffDays < 0;
                                            const isSoon = diffDays >= 0 && diffDays <= 7;

                                            return (
                                                <tr key={doc._id} className={isExpired ? 'row-expired' : isSoon ? 'row-soon' : ''}>
                                                    <td>{doc.fileName}</td>
                                                    <td>{doc.owner}</td>
                                                    <td style={{ fontWeight: 'bold' }}>{new Date(doc.expiryDate).toLocaleDateString()}</td>
                                                    <td>{renderVersionBadge(doc) || '-'}</td>
                                                    <td>{getStatusBadge(doc.status)}</td>
                                                    <td>
                                                        <span className={`expiry-countdown ${isExpired ? 'expired' : isSoon ? 'soon' : 'later'}`}>
                                                            {isExpired ? `Expired ${Math.abs(diffDays)}d ago` : diffDays === 0 ? 'Expires Today' : `${diffDays} days left`}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="btn btn-sm btn-info"
                                                            onClick={() => handleManualNudge(doc._id, doc.fileName, doc.owner)}
                                                            disabled={doc.status === 'Rejected' || doc.status === 'Not Approved' || doc.status === 'Pending' || (doc.status === 'Approved' && doc.reviewStatus === 'Pending') || isExpired}
                                                            title={doc.status === 'Rejected' || doc.status === 'Not Approved' ? "Cannot nudge rejected document" : (doc.status === 'Pending' || doc.reviewStatus === 'Pending') ? "Document still in review" : isExpired ? "Document already expired" : `Send nudge to ${doc.owner}`}
                                                            style={{ opacity: (doc.status === 'Rejected' || doc.status === 'Not Approved' || doc.status === 'Pending' || (doc.status === 'Approved' && doc.reviewStatus === 'Pending') || isExpired) ? 0.5 : 1 }}
                                                        >
                                                            <i className="fas fa-bell"></i> Nudge
                                                        </button>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* USERS TAB */}
                {activeTab === 'users' && (
                    <div className="admin-card">
                        <div className="card-header"><h3>User Management</h3><button className="btn btn-success" onClick={() => setShowUserModal(true)}><i className="fas fa-plus"></i> Add User</button></div>
                        <div className="table-responsive">
                            <table className="admin-table">
                                <thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Department</th><th>Actions</th></tr></thead>
                                <tbody>
                                    {users.map(u => (
                                        <tr key={u._id}>
                                            <td>{u.username}</td><td>{u.email}</td><td><span className={`badge badge-${u.role === 'admin' ? 'admin' : 'pending'}`}>{u.role}</span></td><td>{u.department || '-'}</td>
                                            <td><button className="btn btn-sm btn-danger" onClick={() => deleteUser(u._id)}><i className="fas fa-trash"></i></button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* ANALYTICS TAB */}
                {activeTab === 'analytics' && (
                    <div className="admin-content-inner">
                        <div className="admin-card">
                            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3><i className="fas fa-chart-pie"></i> Interactive Analytics</h3>

                                {/* ⏳ TIME RANGE SELECTOR */}
                                <div className="expiry-tabs" style={{ marginBottom: 0 }}>
                                    {[
                                        { id: 'all', label: 'All Time' },
                                        { id: '7d', label: 'Last 7 Days' },
                                        { id: 'month', label: 'This Month' },
                                        { id: 'year', label: 'This Year' }
                                    ].map(range => (
                                        <button
                                            key={range.id}
                                            className={`sub-tab ${timeRange === range.id ? 'active' : ''}`}
                                            onClick={() => setTimeRange(range.id)}
                                        >
                                            {range.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 👤 USER DISTRIBUTION SUB-STATS */}
                            <div className="analytics-sub-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '15px', marginBottom: '30px' }}>
                                <div className="stat-card" style={{ borderBottom: `4px solid ${getRoleColor('admin')}`, padding: '15px' }}>
                                    <div className="stat-icon" style={{ background: getRoleColor('admin'), width: '35px', height: '35px' }}><i className="fas fa-user-shield"></i></div>
                                    <div><h4 style={{ margin: 0 }}>{users.filter(u => u.role === 'admin').length}</h4><p style={{ fontSize: '0.75rem', margin: 0 }}>Admins</p></div>
                                </div>
                                <div className="stat-card" style={{ borderBottom: `4px solid ${getRoleColor('approver')}`, padding: '15px' }}>
                                    <div className="stat-icon" style={{ background: getRoleColor('approver'), width: '35px', height: '35px' }}><i className="fas fa-file-signature"></i></div>
                                    <div><h4 style={{ margin: 0 }}>{users.filter(u => u.role === 'approver').length}</h4><p style={{ fontSize: '0.75rem', margin: 0 }}>Approvers (L1)</p></div>
                                </div>
                                <div className="stat-card" style={{ borderBottom: `4px solid ${getRoleColor('reviewer')}`, padding: '15px' }}>
                                    <div className="stat-icon" style={{ background: getRoleColor('reviewer'), width: '35px', height: '35px' }}><i className="fas fa-user-check"></i></div>
                                    <div><h4 style={{ margin: 0 }}>{users.filter(u => u.role === 'reviewer').length}</h4><p style={{ fontSize: '0.75rem', margin: 0 }}>Reviewers (L2)</p></div>
                                </div>
                                <div className="stat-card" style={{ borderBottom: `4px solid ${getRoleColor('user')}`, padding: '15px' }}>
                                    <div className="stat-icon" style={{ background: getRoleColor('user'), width: '35px', height: '35px' }}><i className="fas fa-user"></i></div>
                                    <div><h4 style={{ margin: 0 }}>{users.filter(u => u.role === 'user').length}</h4><p style={{ fontSize: '0.75rem', margin: 0 }}>Regular Users</p></div>
                                </div>
                            </div>

                            {/* 🔍 DYNAMIC STATUS FILTER FOR CHARTS */}
                            <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px', marginBottom: '30px', border: '1px solid #e2e8f0', marginTop: '20px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <h5 style={{ margin: 0, color: '#4f46e5' }}>Chart Data Source:</h5>
                                    <div className="expiry-tabs" style={{ marginBottom: 0, background: '#fff' }}>
                                        {['Approver (L1)', 'Reviewer (L2)'].map(filter => (
                                            <button
                                                key={filter}
                                                className={`sub-tab ${analyticsFilter === filter ? 'active' : ''}`}
                                                onClick={() => setAnalyticsFilter(filter)}
                                            >
                                                {filter}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="chart-grid" style={{ marginBottom: '30px' }}>
                            <div style={{ height: '300px' }}><h4 style={{ textAlign: 'center', fontSize: '0.9rem', color: '#64748b' }}>Status Breakdown ({analyticsFilter})</h4><Pie data={getPieData()} options={{ maintainAspectRatio: false }} /></div><br />
                            <div style={{ height: '300px' }}><h4 style={{ textAlign: 'center', fontSize: '0.9rem', color: '#64748b' }}>Departmental Distribution</h4><Bar data={getBarData()} options={{ maintainAspectRatio: false }} /></div>
                        </div>

                        {/* 📊 DYNAMIC CATEGORY SNAPSHOT */}
                        <div className="data-snapshot" style={{ marginTop: '40px' }}>
                            <div className="snapshot-item">
                                <h4>Contracts</h4>
                                <p>{getFilteredAnalyticsDocs().filter(d => d.documentType === 'Contract').length}</p>
                            </div>
                            <div className="snapshot-item">
                                <h4>Agreements</h4>
                                <p>{getFilteredAnalyticsDocs().filter(d => d.documentType === 'Agreement').length}</p>
                            </div>
                            <div className="snapshot-item">
                                <h4>NDAs</h4>
                                <p>{getFilteredAnalyticsDocs().filter(d => d.documentType === 'NDA').length}</p>
                            </div>
                            <div className="snapshot-item">
                                <h4>Total Shown</h4>
                                <p>{getFilteredAnalyticsDocs().length}</p>
                            </div>
                        </div>

                        {/* THE PERFORMANCE BASELINE TABLE HAS BEEN REMOVED */}
                    </div>
                )}

                {/* HELP TAB */}
                {activeTab === 'help' && (
                    <div className="admin-card">
                        <div className="card-header"><h3><i className="fas fa-question-circle"></i> Admin Support & Documentation</h3></div>

                        <div className="help-section">
                            <h4 style={{ color: '#4f46e5' }}><i className="fas fa-rocket"></i> Quick Start Guide</h4>
                            <p>Welcome to the Admin Dashboard. Here is how to manage your document verification ecosystem efficiently:</p>
                            <div className="help-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginTop: '15px' }}>
                                <div className="admin-card" style={{ padding: '15px', marginBottom: 0 }}>
                                    <h5>1. Document Vetting</h5>
                                    <p style={{ fontSize: '0.85rem' }}>Go to **Documents** to review pending requests. Check AI analysis results before approving for blockchain recording.</p>
                                </div>
                                <div className="admin-card" style={{ padding: '15px', marginBottom: 0 }}>
                                    <h5>2. User Management</h5>
                                    <p style={{ fontSize: '0.85rem' }}>Manage user permissions and account requests in the **User Mgmt** tab. Ensure only authorized personnel have access.</p>
                                </div>
                                <div className="admin-card" style={{ padding: '15px', marginBottom: 0 }}>
                                    <h5>3. Expiry Tracking</h5>
                                    <p style={{ fontSize: '0.85rem' }}>Monitor expiring contracts in the **Expiry Docs** tab. Use the "Nudge" feature to notify owners before the deadline.</p>
                                </div>
                            </div>
                        </div>

                        <div className="help-section" style={{ marginTop: '30px' }}>
                            <h4 style={{ color: '#4f46e5' }}><i className="fas fa-lightbulb"></i> Frequently Asked Questions</h4>
                            <details style={{ padding: '10px', borderBottom: '1px solid #eee' }}>
                                <summary style={{ fontWeight: 'bold', cursor: 'pointer' }}>What happens when I approve a document?</summary>
                                <p style={{ fontSize: '0.85rem', marginTop: '5px', paddingLeft: '15px' }}>The document's cryptographic hash is recorded on the Ethereum blockchain via the Ganache network. This creates an immutable, timestamped proof of authenticity.</p>
                            </details>
                            <details style={{ padding: '10px', borderBottom: '1px solid #eee' }}>
                                <summary style={{ fontWeight: 'bold', cursor: 'pointer' }}>How does the DocuSign integration work?</summary>
                                <p style={{ fontSize: '0.85rem', marginTop: '5px', paddingLeft: '15px' }}>Once a user signs a document in DocuSign, our system automatically retrieves the signed PDF, calculates its hash, and syncs it with the blockchain record.</p>
                            </details>
                            <details style={{ padding: '10px', borderBottom: '1px solid #eee' }}>
                                <summary style={{ fontWeight: 'bold', cursor: 'pointer' }}>Can I delete a document from the blockchain?</summary>
                                <p style={{ fontSize: '0.85rem', marginTop: '5px', paddingLeft: '15px' }}>No. Blockchain is immutable. You can mark a document as "Rejected" or let it "Expire" in the system, but the historical proof of its original approval will always remain on the ledger.</p>
                            </details>
                        </div>

                        <div className="help-section" style={{ marginTop: '30px', textAlign: 'center' }}>
                            <p style={{ color: '#64748b' }}>Need Technical Support? Contact **Developer Group - FYP 2026**</p>
                            <button className="btn btn-primary" onClick={() => window.open('mailto:support@contractmanager.ext')}>
                                <i className="fas fa-envelope"></i> Contact Support
                            </button>
                        </div>
                    </div>
                )}
            </main>

            {/* MODAL: ADD USER */}
            {
                showUserModal && (
                    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0, 0, 0, 0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
                        <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '10px', width: '90%', maxWidth: '500px', boxShadow: '0 5px 15px rgba(0,0,0,0.3)', position: 'relative', zIndex: 10000 }}>
                            <h3 style={{ marginTop: 0 }}>Add New User</h3>
                            <div className="form-group"><label>Username</label><input className="form-control" value={newUser.username} onChange={e => setNewUser({ ...newUser, username: e.target.value })} /></div>
                            <div className="form-group"><label>Email</label><input className="form-control" value={newUser.email} onChange={e => setNewUser({ ...newUser, email: e.target.value })} /></div>
                            <div className="form-group"><label>Password</label><input className="form-control" type="password" value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} /></div>
                            <div className="form-group"><label>Role</label><select className="form-control" value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}><option value="user">User</option><option value="approver">Approver</option><option value="reviewer">Reviewer</option><option value="admin">Admin</option></select></div>
                            <div className="form-group"><label>Department</label><input className="form-control" value={newUser.department} onChange={e => setNewUser({ ...newUser, department: e.target.value })} /></div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                                <button className="btn btn-danger" onClick={() => setShowUserModal(false)}>Cancel</button>
                                <button className="btn btn-success" onClick={handleCreateUser}>Create User</button>
                            </div>
                        </div>
                    </div>
                )
            }

            {showSummaryModal && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ maxWidth: '600px', width: '90%', height: 'auto', maxHeight: '80vh', overflowY: 'auto' }}>
                        <div className="modal-header">
                            <h3><i className="fas fa-robot" style={{ color: '#4f46e5' }}></i> AI Analysis Summary</h3>
                            <button className="modal-close" onClick={() => setShowSummaryModal(false)}>&times;</button>
                        </div>
                        <div style={{ padding: '20px', lineHeight: '1.6', color: '#334155' }} dangerouslySetInnerHTML={{ __html: selectedSummary }}></div>
                        <div style={{ textAlign: 'right', marginTop: '20px', borderTop: '1px solid #f1f5f9', paddingTop: '15px' }}>
                            <button className="btn btn-primary" onClick={() => setShowSummaryModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    );
}

export default AdminDashboard;
