import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import './ApproverDashboard.css';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

function ApproverDashboard() {
    const navigate = useNavigate();

    // --- State Variables ---
    const [activeSection, setActiveSection] = useState('approvals');
    const [documents, setDocuments] = useState([]);
    const [filterStatus, setFilterStatus] = useState('Pending');
    const [loading, setLoading] = useState(false);

    // Filtering State
    const [typeFilter, setTypeFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');

    // History Filters (Advanced)
    const [historySearchTerm, setHistorySearchTerm] = useState('');
    const [historyCategoryFilter, setHistoryCategoryFilter] = useState('All');
    const [historyDateFilter, setHistoryDateFilter] = useState('');
    const [historyExpiryFilter, setHistoryExpiryFilter] = useState('All');
    const [historyL1Filter, setHistoryL1Filter] = useState('All');
    const [historyL2Filter, setHistoryL2Filter] = useState('All');

    // Modals State
    const [previewDoc, setPreviewDoc] = useState(null);
    const [rejectDocId, setRejectDocId] = useState(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

    // ✅ NEW: Comparison Modal State
    const [compareDoc, setCompareDoc] = useState(null);
    const [selectedHistoryRow, setSelectedHistoryRow] = useState(null);

    // Analytics Data
    const [analyticsData, setAnalyticsData] = useState(null);
    const [analyticsTypeFilter, setAnalyticsTypeFilter] = useState('');
    const [analyticsStartDate, setAnalyticsStartDate] = useState('');
    const [analyticsEndDate, setAnalyticsEndDate] = useState('');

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

    const fetchDocuments = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axios.get('/api/documents/admin/all');
            setDocuments(res.data);
        } catch (err) {
            console.error("Error fetching docs", err);
        } finally {
            setLoading(false);
        }
    }, []);

    const calculateAnalytics = useCallback(() => {
        const statusCounts = { Pending: 0, Approved: 0, Rejected: 0 };

        // Use filtered set for charts
        let targetDocs = documents;
        
        if (analyticsTypeFilter && analyticsTypeFilter !== 'All Categories') {
            targetDocs = targetDocs.filter(d => (d.documentType || 'General') === analyticsTypeFilter);
        }

        if (analyticsStartDate) {
            const start = new Date(analyticsStartDate).getTime();
            targetDocs = targetDocs.filter(doc => new Date(doc.createdAt || Date.now()).getTime() >= start);
        }

        if (analyticsEndDate) {
            // Set to End of Day for inclusive filtering
            const end = new Date(analyticsEndDate);
            end.setHours(23, 59, 59, 999);
            targetDocs = targetDocs.filter(doc => new Date(doc.createdAt || Date.now()).getTime() <= end.getTime());
        }

        targetDocs.forEach(doc => {
            let s = doc.status || 'Pending';
            if (s === 'Not Approved') s = 'Rejected';
            if (statusCounts[s] !== undefined) statusCounts[s]++;
            else statusCounts.Pending++;
        });

        const total = targetDocs.length;
        const pendingPct = total ? ((statusCounts.Pending / total) * 100).toFixed(1) : 0;
        const approvedPct = total ? ((statusCounts.Approved / total) * 100).toFixed(1) : 0;
        const rejectedPct = total ? ((statusCounts.Rejected / total) * 100).toFixed(1) : 0;

        setAnalyticsData({
            pie: {
                labels: ['Pending', 'Approved', 'Rejected'],
                datasets: [{
                    data: [statusCounts.Pending, statusCounts.Approved, statusCounts.Rejected],
                    backgroundColor: ['#ffc107', '#28a745', '#dc3545']
                }]
            },
            bar: {
                labels: ['Pending', 'Approved', 'Rejected'],
                datasets: [{
                    label: 'Document Count',
                    data: [statusCounts.Pending, statusCounts.Approved, statusCounts.Rejected],
                    backgroundColor: ['#ffc107', '#28a745', '#dc3545']
                }]
            },
            summary: statusCounts,
            percentages: { pendingPct, approvedPct, rejectedPct, total }
        });
    }, [documents, analyticsTypeFilter, analyticsStartDate, analyticsEndDate]);

    useEffect(() => {
        fetchDocuments();
    }, [fetchDocuments]);

    useEffect(() => {
        if (activeSection === 'analytics') {
            calculateAnalytics();
        }
        setTypeFilter('');
        setDateFilter('');
    }, [documents, activeSection, calculateAnalytics]);


    const handleDownloadDoc = async (url, fileName) => {
        try {
            const downloadUrl = url.includes('cloudinary.com')
                ? url.replace('/upload/', '/upload/fl_attachment/')
                : url;

            const resp = await fetch(downloadUrl);
            const blob = await resp.blob();
            const link = document.createElement('a');
            link.href = window.URL.createObjectURL(blob);
            link.download = fileName || "document.pdf";
            document.body.appendChild(link);
            link.click();
            window.URL.revokeObjectURL(link.href);
            document.body.removeChild(link);
        } catch (err) {
            const downloadUrl = url.includes('cloudinary.com')
                ? url.replace('/upload/', '/upload/fl_attachment/')
                : url;
            window.open(downloadUrl, '_blank');
        }
    };

    const handleStatusChange = async (id, newStatus, reason = null) => {
        const approverIdentity = localStorage.getItem('email') || localStorage.getItem('username') || "Approver"; try {
            await axios.post('/api/documents/review', {
                id: id,
                status: newStatus,
                reason: reason,
                approverName: approverIdentity
            });
            alert(`Document marked as ${newStatus}`);
            fetchDocuments();
        } catch (err) {
            alert("Error updating status");
        }
    };

    const handleRejectSubmit = () => {
        if (!rejectDocId) return;
        if (!rejectionReason.trim()) return alert("Please provide a reason.");

        handleStatusChange(rejectDocId, 'Rejected', rejectionReason);
        setRejectDocId(null);
        setRejectionReason('');
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    // ✅ NEW HELPER: Get Version Badge (Aligned)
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

    // ✅ NEW HELPER: Get Oldest Version from History for Comparison
    const getOldVersion = (doc) => {
        if (!doc.history || doc.history.length === 0) return null;
        return doc.history[doc.history.length - 1]; // Get most recent archived
    };

    // Helper to check urgency (Start Date in next 2 days)
    const checkUrgency = (doc) => {
        if (!doc.startDate || doc.status !== 'Pending') return false;
        const today = new Date();
        const start = new Date(doc.startDate);
        const diffTime = start - today;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= 2;
    };

    const getUrgencyLabel = (doc) => {
        const today = new Date();
        if (doc.startDate) {
            const start = new Date(doc.startDate);
            const diffTime = start - today;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays >= 0 && diffDays <= 2) {
                return <span className="badge" style={{ background: '#ff4444', color: 'white', fontSize: '0.75rem' }}>Starts in {diffDays} days!</span>;
            }
        }
        if (doc.expiryDate) {
            const end = new Date(doc.expiryDate);
            const diffTime = end - today;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays > 0 && diffDays <= 5) {
                return <span className="badge" style={{ background: '#ffbb33', color: 'black', fontSize: '0.75rem' }}>Expires in {diffDays} days</span>;
            }
            if (diffDays < 0) {
                return <span className="badge" style={{ background: '#212121', color: 'white', fontSize: '0.75rem' }}>EXPIRED</span>;
            }
        }
        return null;
    };

    const getFilteredDocs = (statusMode = false) => {
        let docs = documents;
        if (statusMode) {
            const targetStatus = filterStatus === 'Rejected' ? ['Rejected', 'Not Approved'] : [filterStatus];
            docs = docs.filter(doc => targetStatus.includes(doc.status));

            // Legacy tracking filters for Recent Activity
            if (typeFilter) {
                docs = docs.filter(doc => (doc.documentType || 'General') === typeFilter);
            }
            if (dateFilter) {
                docs = docs.filter(doc => {
                    const docDate = new Date(doc.createdAt || Date.now()).toISOString().split('T')[0];
                    return docDate === dateFilter;
                });
            }
        } else {
            // History view should only show decisions (Approved/Rejected/Not Approved)
            docs = docs.filter(doc => doc.status !== 'Pending');

            // --- Apply Advanced History Filters ---
            
            // Search (Name or Owner)
            if (historySearchTerm) {
                const searchLower = historySearchTerm.toLowerCase();
                docs = docs.filter(doc => 
                    (doc.fileName && doc.fileName.toLowerCase().includes(searchLower)) ||
                    (doc.owner && doc.owner.toLowerCase().includes(searchLower))
                );
            }

            // Category
            if (historyCategoryFilter && historyCategoryFilter !== 'All') {
                if (historyCategoryFilter === 'Other') {
                    const standardTypes = ['Contract', 'Agreement', 'Invoice', 'NDA'];
                    docs = docs.filter(doc => !standardTypes.includes(doc.documentType || 'General'));
                } else {
                    docs = docs.filter(doc => (doc.documentType || 'General') === historyCategoryFilter);
                }
            }

            // Upload Date
            if (historyDateFilter) {
                docs = docs.filter(doc => {
                    const docDate = new Date(doc.createdAt || Date.now()).toISOString().split('T')[0];
                    return docDate === historyDateFilter;
                });
            }

            // Expiration
            if (historyExpiryFilter && historyExpiryFilter !== 'All') {
                const today = new Date();
                docs = docs.filter(doc => {
                    if (!doc.expiryDate) return historyExpiryFilter === 'Active';
                    const expDate = new Date(doc.expiryDate);
                    const diffDays = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
                    
                    if (historyExpiryFilter === 'Expired') return diffDays < 0;
                    if (historyExpiryFilter === 'Soon') return diffDays >= 0 && diffDays <= 5;
                    if (historyExpiryFilter === 'Active') return diffDays >= 0;
                    return true;
                });
            }

            // L1 Status
            if (historyL1Filter && historyL1Filter !== 'All') {
                docs = docs.filter(doc => doc.status === historyL1Filter);
            }

            // L2 Status
            if (historyL2Filter && historyL2Filter !== 'All') {
                docs = docs.filter(doc => {
                    if (!doc.l2Status) {
                        return historyL2Filter === 'Pending'; // Treat missing L2 as pending by default
                    }
                    return doc.l2Status === historyL2Filter;
                });
            }
        }
        
        return docs.sort((a, b) => {
            const urgentA = checkUrgency(a);
            const urgentB = checkUrgency(b);
            if (urgentA && !urgentB) return -1;
            if (!urgentA && urgentB) return 1;
            return 0;
        });
    };


    const formatDate = (dateString) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString();
    };

    return (
        <div className="dashboard">
            <div className="sidebar">
                <div>
                    <div className="approver-info-display">
                        <i className="fas fa-id-badge"></i>
                        <div className="approver-info-text">
                            <span className="approver-id-label">ROLE</span>
                            <span style={{ fontWeight: 800 }}>Approver</span>
                        </div>
                    </div>
                    <h3><i className="fas fa-user-check"></i> Approver Dashboard</h3>
                    <ul className="sidebar-menu">
                        <li>
                            <button className={activeSection === 'approvals' ? 'active' : ''} onClick={() => setActiveSection('approvals')}>
                                <i className="fas fa-clipboard-list"></i> Approvals
                            </button>
                        </li>
                        <li>
                            <button className={activeSection === 'documents' ? 'active' : ''} onClick={() => setActiveSection('documents')}>
                                <i className="fas fa-history"></i> History
                            </button>
                        </li>
                        <li>
                            <button className={activeSection === 'analytics' ? 'active' : ''} onClick={() => setActiveSection('analytics')}>
                                <i className="fas fa-brain"></i> Analytics Dashboard
                            </button>
                        </li>
                    </ul>
                </div>
                <div className="sidebar-footer">
                    <ul className="sidebar-menu">
                        <li>
                            <button className={activeSection === 'help' ? 'active' : ''} onClick={() => setActiveSection('help')}>
                                <i className="fas fa-question-circle"></i> Help Center
                            </button>
                        </li>
                        <li>
                            <button onClick={() => setShowLogoutConfirm(true)} style={{ color: '#ef4444' }}>
                                <i className="fas fa-sign-out-alt"></i> Sign Out
                            </button>
                        </li>
                    </ul>
                </div>
            </div>

            <div className="main-content">

                {/* 1. APPROVALS SECTION */}
                {activeSection === 'approvals' && (
                    <div className="dashboard-section">
                        <div className="card">
                            <div className="card-header">
                                <h3>{filterStatus} Approvals ({getFilteredDocs(true).length})</h3>
                                <button className="btn btn-primary" onClick={fetchDocuments}><i className="fas fa-sync-alt"></i> Refresh</button>
                            </div>

                            <div className="tabs">
                                <div className={`tab ${filterStatus === 'Pending' ? 'active' : ''}`} onClick={() => setFilterStatus('Pending')}>Pending</div>
                                <div className={`tab ${filterStatus === 'Approved' ? 'active' : ''}`} onClick={() => setFilterStatus('Approved')}>Approved</div>
                                <div className={`tab ${filterStatus === 'Rejected' ? 'active' : ''}`} onClick={() => setFilterStatus('Rejected')}>Rejected</div>
                            </div>

                            <div className="table-wrapper">
                                <table id="documents-table">
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Ver</th> {/* ✅ NEW: Version Column */}
                                            <th>Update?</th> {/* ✅ NEW: Compare Button Column */}
                                            <th>Type
                                                <select className="header-filter-control" onChange={(e) => setTypeFilter(e.target.value)} value={typeFilter}>
                                                    <option value="">All</option>
                                                    <option value="Contract">Contract</option>
                                                    {/* ... other options ... */}
                                                    <option value="Other">Other</option>
                                                </select>
                                            </th>
                                            <th>Uploaded By</th>
                                            <th>Uploaded On</th>
                                            <th>Timeline & Urgency</th>
                                            <th>Risk Score</th>
                                            {filterStatus === 'Rejected' && <th>Rejection Reason</th>}
                                            <th>AI Summary</th>
                                            <th>Action</th>
                                            <th>View</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? <tr><td colSpan="12" style={{ textAlign: 'center' }}>Loading...</td></tr> :
                                            getFilteredDocs(true).length === 0 ? <tr><td colSpan="12" style={{ textAlign: 'center' }}>No documents found.</td></tr> :
                                                getFilteredDocs(true).map(doc => {
                                                    const isUrgent = checkUrgency(doc);
                                                    return (
                                                        <tr key={doc._id} style={{
                                                            backgroundColor: isUrgent ? '#fff0f0' : 'inherit',
                                                            borderLeft: isUrgent ? '5px solid #dc3545' : 'none'
                                                        }}>
                                                            <td>
                                                                {doc.fileName}
                                                                {isUrgent && <i className="fas fa-exclamation-circle" style={{ color: '#dc3545', marginLeft: '5px' }} title="Urgent: Starts soon!"></i>}
                                                            </td>

                                                            {/* ✅ Display Version Badge */}
                                                            <td>{renderVersionBadge(doc) || <span className="text-muted">-</span>}</td>

                                                            {/* ✅ Compare Button (Only if history exists) */}
                                                            <td>
                                                                {doc.history && doc.history.length > 0 ? (
                                                                    <button className="btn btn-sm btn-info" onClick={() => setCompareDoc(doc)} style={{ fontSize: '0.75rem', padding: '2px 6px' }}>
                                                                        <i className="fas fa-exchange-alt"></i> Compare
                                                                    </button>
                                                                ) : <span className="text-muted" style={{ fontSize: '0.8rem' }}>No History</span>}
                                                            </td>

                                                            <td><span className="badge" style={{ background: '#e2e6ea', color: '#333' }}>{doc.documentType || 'General'}</span></td>
                                                            <td>{doc.owner || 'User'}</td>
                                                            <td>{formatDate(doc.createdAt)}</td>
                                                            <td>
                                                                <div style={{ fontSize: '0.85rem' }}>
                                                                    {doc.startDate && <div style={{ fontWeight: isUrgent ? 'bold' : 'normal', color: isUrgent ? '#dc3545' : '#555' }}>Start: {formatDate(doc.startDate)}</div>}
                                                                    <div style={{ color: '#d9534f' }}>End: {formatDate(doc.expiryDate)}</div>
                                                                </div>
                                                                <div style={{ marginTop: '5px' }}>
                                                                    {getUrgencyLabel(doc)}
                                                                </div>
                                                            </td>
                                                            <td><span className={`status-badge ${doc.riskScore === 'High' ? 'rejected' : doc.riskScore === 'Medium' ? 'pending' : 'approved'}`}>{doc.riskScore}</span></td>

                                                            {filterStatus === 'Rejected' && (
                                                                <td style={{ maxWidth: '200px' }}>
                                                                    <span className="rejection-reason">{doc.rejectionReason || "No reason provided"}</span>
                                                                </td>
                                                            )}

                                                            <td>
                                                                <button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}>
                                                                    <i className="fas fa-robot"></i> Summary
                                                                </button>
                                                            </td>

                                                            <td>
                                                                <select
                                                                    className="select-status"
                                                                    disabled={doc.status !== 'Pending' || (doc.expiryDate && new Date(doc.expiryDate) < new Date())}
                                                                    value={doc.status}
                                                                    onChange={(e) => {
                                                                        if (e.target.value === 'Approved') handleStatusChange(doc._id, 'Approved');
                                                                        if (e.target.value === 'Rejected') setRejectDocId(doc._id);
                                                                    }}
                                                                >
                                                                    <option value="Pending">Pending</option>
                                                                    <option value="Approved">Approve</option>
                                                                    <option value="Rejected">Reject</option>
                                                                </select>
                                                            </td>
                                                            <td>
                                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                                    <button className="btn btn-icon btn-view" onClick={() => setPreviewDoc(doc)} title="View PDF">
                                                                        <i className="fas fa-eye"></i>
                                                                    </button>
                                                                    <button onClick={() => handleDownloadDoc(doc.fileUrl, doc.fileName)} className="btn btn-icon btn-download" style={{ background: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '6px', border: 'none' }} title="Download">
                                                                        <i className="fas fa-download"></i>
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )
                                                })
                                        }
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
                {/* 2. HISTORY SECTION */}
                {activeSection === 'documents' && (
                    <div className="dashboard-section">
                        <div className="card">
                            <div className="card-header">
                                <h3>All Documents History</h3>
                                <button className="btn btn-primary" onClick={fetchDocuments}><i className="fas fa-sync-alt"></i> Refresh</button>
                            </div>

                            <div className="filter-bar" style={{ display: 'flex', gap: '15px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', marginBottom: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Search:</label>
                                    <input type="text" className="form-control" placeholder="Document or owner..." value={historySearchTerm} onChange={(e) => setHistorySearchTerm(e.target.value)} style={{ width: '180px', margin: 0, padding: '6px 10px' }} />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Category:</label>
                                    <select className="form-control" value={historyCategoryFilter} onChange={(e) => setHistoryCategoryFilter(e.target.value)} style={{ width: '130px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Contract">Contract</option>
                                        <option value="Agreement">Agreement</option>
                                        <option value="Invoice">Invoice</option>
                                        <option value="NDA">NDA</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}><i className="fas fa-calendar-alt" style={{ color: '#4f46e5', marginRight: '4px' }}></i>Upload Date:</label>
                                    <input type="date" className="form-control" value={historyDateFilter} onChange={(e) => setHistoryDateFilter(e.target.value)} style={{ width: '160px', margin: 0 }} />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>Expiration:</label>
                                    <select className="form-control" value={historyExpiryFilter} onChange={(e) => setHistoryExpiryFilter(e.target.value)} style={{ width: '130px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All Status</option>
                                        <option value="Active">Active</option>
                                        <option value="Soon">Expiring Soon</option>
                                        <option value="Expired">Expired</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L1 Status:</label>
                                    <select className="form-control" value={historyL1Filter} onChange={(e) => setHistoryL1Filter(e.target.value)} style={{ width: '120px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Rejected">Rejected</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L2 Status:</label>
                                    <select className="form-control" value={historyL2Filter} onChange={(e) => setHistoryL2Filter(e.target.value)} style={{ width: '120px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Pending">Pending</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Rejected">Rejected</option>
                                        <option value="Not Approved">Not Approved</option>
                                    </select>
                                </div>
                                <button className="btn btn-sm btn-secondary" style={{ padding: '8px 16px' }} onClick={() => { setHistorySearchTerm(''); setHistoryCategoryFilter('All'); setHistoryDateFilter(''); setHistoryExpiryFilter('All'); setHistoryL1Filter('All'); setHistoryL2Filter('All'); }}>Reset</button>
                            </div>

                            <div className="table-wrapper" style={{ overflowX: 'auto', paddingBottom: '10px' }}>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Ver</th>
                                            <th>Type</th>
                                            <th>Uploaded By</th>
                                            <th>Uploaded On</th> {/* ✅ NEW */}
                                            <th>Expiry Date</th>
                                            <th>Status</th>
                                            <th>Approved By</th>
                                            <th>Approved At</th>
                                            <th>L2 Status</th>
                                            <th>Reviewed By</th>
                                            <th>Reviewed At</th>
                                            <th>AI Summary</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {getFilteredDocs(false).length === 0 ? <tr><td colSpan="14" style={{ textAlign: 'center', padding: '40px' }}>No historical decisions found.</td></tr> :
                                            getFilteredDocs(false).map(doc => (
                                                <tr 
                                                    key={doc._id}
                                                    onClick={() => setSelectedHistoryRow(doc._id)}
                                                    style={{ 
                                                        backgroundColor: selectedHistoryRow === doc._id ? '#e2e8f0' : 'transparent', 
                                                        cursor: 'pointer',
                                                        transition: 'background-color 0.2s ease'
                                                    }}
                                                >
                                                    <td style={{ fontWeight: 600 }}>{doc.fileName}</td>
                                                    <td>{renderVersionBadge(doc) || '-'}</td>
                                                    <td><span className="badge" style={{ background: '#f1f5f9', color: '#475569' }}>{doc.documentType || 'General'}</span></td>
                                                    <td>{doc.owner || 'User'}</td>
                                                    <td style={{ fontSize: '0.8rem' }}>{formatDate(doc.createdAt)}</td>
                                                    <td style={{ color: '#ef4444', fontWeight: 500 }}>{formatDate(doc.expiryDate)}</td>

                                                    <td>
                                                        <span className={`status-badge ${doc.status === 'Approved' ? 'approved' : 'rejected'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px' }}>
                                                            <i className={doc.status === 'Approved' ? 'fas fa-check-circle' : 'fas fa-times-circle'}></i>
                                                            {doc.status}
                                                        </span>
                                                        {(doc.status === 'Rejected' || doc.status === 'Not Approved') && doc.rejectionReason && (
                                                            <div className="rejection-reason" style={{ fontSize: '0.75rem', marginTop: '8px' }}>{doc.rejectionReason}</div>
                                                        )}
                                                    </td>
                                                    <td style={{ fontWeight: 500 }}>{doc.approver || '-'}</td>
                                                    <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                                        {doc.l1ApprovedAt ? new Date(doc.l1ApprovedAt).toLocaleString() : '-'}
                                                    </td>

                                                    <td>
                                                        {doc.status === 'Rejected' || doc.status === 'Not Approved' ? (
                                                            <span style={{ fontWeight: 500, color: '#94a3b8' }}>-</span>
                                                        ) : (
                                                            <>
                                                                <span className={`status-badge ${doc.reviewStatus === 'Approved' ? 'approved' : doc.reviewStatus === 'Pending' ? 'pending' : 'rejected'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px' }}>
                                                                    <i className={doc.reviewStatus === 'Approved' ? 'fas fa-check-double' : doc.reviewStatus === 'Pending' ? 'fas fa-hourglass-half' : 'fas fa-times-circle'}></i>
                                                                    {doc.reviewStatus || 'Pending'}
                                                                </span>
                                                                {(doc.reviewStatus === 'Rejected' || doc.reviewStatus === 'Not Approved') && doc.rejectionReason && (
                                                                    <div className="rejection-reason" style={{ fontSize: '0.75rem', marginTop: '8px', color: '#ef4444', background: '#fef2f2', padding: '4px 8px', borderRadius: '4px' }}>
                                                                        <i className="fas fa-exclamation-circle" style={{ marginRight: '4px' }}></i>
                                                                        {doc.rejectionReason}
                                                                    </div>
                                                                )}
                                                            </>
                                                        )}
                                                    </td>
                                                    <td style={{ fontWeight: 500 }}>{doc.status === 'Rejected' || doc.status === 'Not Approved' ? '-' : (doc.reviewer || '-')}</td>
                                                    <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                                        {doc.status === 'Rejected' || doc.status === 'Not Approved' ? '-' : (doc.l2ReviewedAt ? new Date(doc.l2ReviewedAt).toLocaleString() : '-')}
                                                    </td>

                                                    <td>
                                                        <button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}>
                                                            <i className="fas fa-robot"></i> Summary
                                                        </button>
                                                    </td>
                                                    <td>
                                                        <div style={{ display: 'flex', gap: '8px' }}>
                                                            <button className="btn btn-icon btn-primary" style={{ background: '#4f46e5', width: '28px', height: '28px' }} onClick={() => setPreviewDoc(doc)} title="View PDF">
                                                                <i className="fas fa-eye" style={{ fontSize: '0.75rem' }}></i>
                                                            </button>
                                                            <button onClick={() => handleDownloadDoc(doc.fileUrl, doc.fileName)} className="btn btn-icon" style={{ background: '#f1f5f9', color: '#475569', width: '28px', height: '28px', border: 'none' }} title="Download">
                                                                <i className="fas fa-download" style={{ fontSize: '0.75rem' }}></i>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* ... (Analytics and Help Sections remain unchanged) ... */}
                {activeSection === 'analytics' && analyticsData && (
                    <div className="dashboard-section">
                        <h2 style={{ fontWeight: 800, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
                            <i className="fas fa-brain" style={{ color: '#4f46e5' }}></i> Analytics Dashboard
                        </h2>

                        <div style={{ display: 'flex', gap: '20px', marginBottom: '25px', alignItems: 'center', background: 'rgba(255, 255, 255, 0.6)', padding: '15px 25px', borderRadius: '20px', border: '1px solid #e2e8f0', backdropFilter: 'blur(10px)', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div className="help-icon-box" style={{ width: '35px', height: '35px', fontSize: '0.9rem', background: 'rgba(79, 70, 229, 0.1)', color: 'var(--primary)', marginBottom: 0 }}>
                                    <i className="fas fa-filter"></i>
                                </div>
                                <span style={{ fontWeight: '700', color: '#475569', fontSize: '0.9rem' }}>Analytics Focus:</span>
                            </div>
                            
                            <select
                                className="form-control"
                                style={{ width: '200px', margin: 0, padding: '8px 15px', borderRadius: '12px', fontWeight: '600', border: '1.5px solid #cbd5e1' }}
                                value={analyticsTypeFilter}
                                onChange={(e) => setAnalyticsTypeFilter(e.target.value)}
                            >
                                <option value="">All Categories</option>
                                <option value="Contract">Contracts</option>
                                <option value="Agreement">Agreements</option>
                                <option value="Invoice">Invoices</option>
                                <option value="NDA">NDAs</option>
                                <option value="Other">Other Category</option>
                            </select>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontWeight: '600', color: '#64748b', fontSize: '0.9rem' }}>From:</span>
                                <input 
                                    type="date" 
                                    className="form-control" 
                                    style={{ width: '150px', margin: 0, padding: '8px 15px', borderRadius: '12px', fontWeight: '500', border: '1.5px solid #cbd5e1' }}
                                    value={analyticsStartDate}
                                    onChange={(e) => setAnalyticsStartDate(e.target.value)}
                                />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontWeight: '600', color: '#64748b', fontSize: '0.9rem' }}>To:</span>
                                <input 
                                    type="date" 
                                    className="form-control" 
                                    style={{ width: '150px', margin: 0, padding: '8px 15px', borderRadius: '12px', fontWeight: '500', border: '1.5px solid #cbd5e1' }}
                                    value={analyticsEndDate}
                                    onChange={(e) => setAnalyticsEndDate(e.target.value)}
                                />
                            </div>

                            <button 
                                className="btn btn-sm btn-secondary" 
                                style={{ borderRadius: '12px', padding: '8px 20px', fontWeight: '600' }}
                                onClick={() => {
                                    setAnalyticsTypeFilter('');
                                    setAnalyticsStartDate('');
                                    setAnalyticsEndDate('');
                                }}
                            >
                                <i className="fas fa-undo-alt" style={{ marginRight: '6px' }}></i> Reset
                            </button>
                        </div>

                        <div className="stats-container" style={{ display: 'flex', gap: '20px', marginBottom: '30px' }}>
                            <div className="stat-card">
                                <span className="stat-title">Pending</span>
                                <span className="stat-value">{analyticsData.summary.Pending}</span>
                                <span className="stat-percentage text-pending"><i className="fas fa-clock"></i> {analyticsData.percentages.pendingPct}%</span>
                            </div>
                            <div className="stat-card">
                                <span className="stat-title">Approved</span>
                                <span className="stat-value">{analyticsData.summary.Approved}</span>
                                <span className="stat-percentage text-approved"><i className="fas fa-check-double"></i> {analyticsData.percentages.approvedPct}%</span>
                            </div>
                            <div className="stat-card">
                                <span className="stat-title">Rejected</span>
                                <span className="stat-value">{analyticsData.summary.Rejected}</span>
                                <span className="stat-percentage text-rejected"><i className="fas fa-times-circle"></i> {analyticsData.percentages.rejectedPct}%</span>
                            </div>
                            <div className="stat-card">
                                <span className="stat-title">Total</span>
                                <span className="stat-value">{analyticsData.percentages.total}</span>
                                <span className="stat-percentage" style={{ color: '#6366f1' }}><i className="fas fa-globe"></i> Global</span>
                            </div>
                        </div>

                        <div className="analytics-grid">
                            <div className="card chart-card">
                                <div className="chart-header-content">
                                    <i className="fas fa-chart-pie" style={{ color: '#ec4899' }}></i>
                                    <span>Approval Status (Distribution)</span>
                                </div>
                                <div className="chart-container">
                                    <Pie
                                        data={analyticsData.pie}
                                        options={{
                                            maintainAspectRatio: false,
                                            plugins: {
                                                legend: {
                                                    position: 'bottom',
                                                    labels: { usePointStyle: true, padding: 20, font: { family: 'Inter', size: 12, weight: '600' } }
                                                },
                                                tooltip: { backgroundColor: 'rgba(30, 41, 59, 0.9)', padding: 12, titleFont: { size: 14 }, bodyFont: { size: 13 } }
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                            <div className="card chart-card">
                                <div className="chart-header-content">
                                    <i className="fas fa-chart-bar" style={{ color: '#8b5cf6' }}></i>
                                    <span>Approval Status (Volume)</span>
                                </div>
                                <div className="chart-container">
                                    <Bar
                                        data={analyticsData.bar}
                                        options={{
                                            maintainAspectRatio: false,
                                            scales: {
                                                y: { beginAtZero: true, grid: { display: false } },
                                                x: { grid: { display: false } }
                                            },
                                            plugins: {
                                                legend: { display: false },
                                                tooltip: { backgroundColor: 'rgba(30, 41, 59, 0.9)', padding: 12 }
                                            },
                                            animation: { duration: 2000, easing: 'easeOutQuart' }
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* 4. HELP SECTION */}
                {activeSection === 'help' && (
                    <div className="dashboard-section">
                        <div className="help-grid">
                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(79, 70, 229, 0.1)', color: 'var(--primary)' }}>
                                    <i className="fas fa-file-signature"></i>
                                </div>
                                <h4>Vetting Protocol</h4>
                                <p>Review pending documents in your queue. Ensure all metadata matches the physical file before approving for blockchain synchronization.</p>
                                <ul className="help-list">
                                    <li>Verify owner identity</li>
                                    <li>Check document expiration</li>
                                    <li>Confirm classification tags</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--success)' }}>
                                    <i className="fas fa-shield-alt"></i>
                                </div>
                                <h4>Risk Mitigation</h4>
                                <p>Utilize the AI Risk Score to identify potential anomalies. Higher scores require manual deep-dives into the document contents.</p>
                                <ul className="help-list">
                                    <li>High Risk: Deep Audit</li>
                                    <li>Medium: Verified Review</li>
                                    <li>Low: Standard Vetting</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--warning)' }}>
                                    <i className="fas fa-history"></i>
                                </div>
                                <h4>Version Comparison</h4>
                                <p>When a document is re-uploaded, use the "Compare" feature to see a side-by-side view of the previous and current versions.</p>
                                <ul className="help-list">
                                    <li>Detect line item changes</li>
                                    <li>Verify fix implementations</li>
                                    <li>Audit version history</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(14, 165, 233, 0.1)', color: 'var(--secondary)' }}>
                                    <i className="fas fa-link"></i>
                                </div>
                                <h4>Blockchain Sync</h4>
                                <p>Once approved, documents are hashed and synced with the Ganache network. This ensures an immutable trail of vetting decisions.</p>
                                <ul className="help-list">
                                    <li>Hash generation (SHA-256)</li>
                                    <li>Immutable timestamping</li>
                                    <li>Cross-portal verification</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                )}

            </div>
            {compareDoc && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ width: '95vw', height: '95vh', maxWidth: 'none', display: 'flex', flexDirection: 'column' }}>
                        <div className="modal-header">
                            <h3><i className="fas fa-exchange-alt"></i> Version Comparison: {compareDoc.fileName}</h3>
                            <button className="modal-close" onClick={() => setCompareDoc(null)}>&times;</button>
                        </div>

                        <div style={{ flex: 1, display: 'flex', gap: '20px', padding: '10px', overflow: 'hidden' }}>
                            {/* LEFT: OLD DOC */}
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRight: '2px solid #eee', paddingRight: '10px' }}>
                                <div style={{ marginBottom: '10px', padding: '10px', background: '#fff5f5', borderRadius: '5px', borderLeft: '5px solid #dc3545' }}>
                                    <h4 style={{ color: '#dc3545', margin: 0 }}>
                                        Previous Version
                                        {getOldVersion(compareDoc)?.version ? ` (V${getOldVersion(compareDoc).version})` : ' (Old)'}
                                    </h4>
                                    <p style={{ fontSize: '0.85rem', color: '#555', margin: '5px 0' }}>
                                        <strong>Rejection Reason:</strong> {getOldVersion(compareDoc)?.rejectionReason || "N/A"}
                                    </p>
                                </div>
                                <iframe
                                    src={`https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(getOldVersion(compareDoc)?.fileUrl)}`}
                                    style={{ width: '100%', flex: 1, border: '1px solid #ddd' }}
                                    title="old-version"
                                ></iframe>
                            </div>

                            {/* RIGHT: NEW DOC */}
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingLeft: '10px' }}>
                                <div style={{ marginBottom: '10px', padding: '10px', background: '#f0fff4', borderRadius: '5px', borderLeft: '5px solid #28a745' }}>
                                    <h4 style={{ color: '#28a745', margin: 0 }}>
                                        New Version
                                        {compareDoc.version ? ` (V${compareDoc.version})` : ' (New)'}
                                    </h4>
                                    <p style={{ fontSize: '0.85rem', color: '#555', margin: '5px 0' }}>
                                        <strong>AI Risk Score:</strong> {compareDoc.riskScore}
                                    </p>
                                </div>
                                <iframe
                                    src={`https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(compareDoc.fileUrl)}`}
                                    style={{ width: '100%', flex: 1, border: '1px solid #ddd' }}
                                    title="new-version"
                                ></iframe>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ... (Modals remain unchanged) ... */}
            {previewDoc && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ width: '60vw', height: '90vh', maxWidth: '1000px' }}>
                        <div className="modal-header">
                            <h3>Preview: {previewDoc.fileName}</h3>
                            <button className="modal-close" onClick={() => setPreviewDoc(null)}>&times;</button>
                        </div>
                        <iframe src={previewDoc.fileUrl} className="document-viewer" title="preview" style={{ width: '100%', height: '100%', border: 'none' }}></iframe>
                    </div>
                </div>
            )}

            {rejectDocId && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ maxWidth: '500px', height: 'auto' }}>
                        <div className="modal-header"><h3>Reason for Rejection</h3><button className="modal-close" onClick={() => setRejectDocId(null)}>&times;</button></div>
                        <textarea rows="5" style={{ width: '100%', padding: '0.5rem', margin: '1rem 0' }} placeholder="Enter reason..." value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)}></textarea>
                        <div style={{ textAlign: 'right' }}><button className="btn btn-primary" onClick={handleRejectSubmit}>Submit Rejection</button></div>
                    </div>
                </div>
            )}

            {showLogoutConfirm && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ maxWidth: '400px', height: 'auto' }}>
                        <div className="modal-header"><h3>Confirm Logout</h3><button className="modal-close" onClick={() => setShowLogoutConfirm(false)}>&times;</button></div>
                        <p style={{ padding: '1rem' }}>Are you sure?</p>
                        <div className="modal-footer"><button className="btn" onClick={() => setShowLogoutConfirm(false)}>Cancel</button><button className="btn btn-danger" onClick={handleLogout}>Logout</button></div>
                    </div>
                </div>
            )}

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

        </div>
    );
}

export default ApproverDashboard;
