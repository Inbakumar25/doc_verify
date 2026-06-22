import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import './ReviewerDashboard.css';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

function ReviewerDashboard() {
    const navigate = useNavigate();

    // --- State Variables ---
    const [activeSection, setActiveSection] = useState('approvals');
    const [documents, setDocuments] = useState([]);
    const [filterTab, setFilterTab] = useState('Pending');

    const [typeFilter, setTypeFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');

    // History Filters (Advanced)
    const [historySearchTerm, setHistorySearchTerm] = useState('');
    const [historyCategoryFilter, setHistoryCategoryFilter] = useState('All');
    const [historyDateFilter, setHistoryDateFilter] = useState('');
    const [historyExpiryFilter, setHistoryExpiryFilter] = useState('All');
    // eslint-disable-next-line no-unused-vars
    const [historyL1Filter, setHistoryL1Filter] = useState('All');
    const [historyL2Filter, setHistoryL2Filter] = useState('All');

    const [previewDoc, setPreviewDoc] = useState(null);
    const [rejectDocId, setRejectDocId] = useState(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [showSummaryModal, setShowSummaryModal] = useState(false);
    const [selectedSummary, setSelectedSummary] = useState('');

    const [analyticsData, setAnalyticsData] = useState(null);
    const [analyticsTypeFilter, setAnalyticsTypeFilter] = useState('All');
    const [analyticsStartDate, setAnalyticsStartDate] = useState('');
    const [analyticsEndDate, setAnalyticsEndDate] = useState('');

    const fetchDocuments = useCallback(async () => {
        try {
            const res = await axios.get('/api/documents/admin/all');
            setDocuments(res.data);
        } catch (err) {
            console.error("Error fetching docs", err);
        }
    }, []);

    const calculateAnalytics = useCallback(() => {
        const stats = { Pending: 0, Approved: 0, Rejected: 0 };
        const reviewerDocs = documents.filter(doc => {
            if (doc.status !== 'Approved') return false;
            
            // Category Filter
            if (analyticsTypeFilter && analyticsTypeFilter !== 'All') {
                if (analyticsTypeFilter === 'Other') {
                    const standardTypes = ['Contract', 'Agreement', 'Invoice', 'NDA'];
                    if (standardTypes.includes(doc.documentType || 'General')) return false;
                } else {
                    if ((doc.documentType || 'General') !== analyticsTypeFilter) return false;
                }
            }

            // Date Filters
            const docDateStr = new Date(doc.createdAt || Date.now()).toISOString().split('T')[0];
            if (analyticsStartDate && docDateStr < analyticsStartDate) return false;
            if (analyticsEndDate && docDateStr > analyticsEndDate) return false;

            return true;
        });

        reviewerDocs.forEach(doc => {
            let s = doc.reviewStatus || 'Pending';
            if (s === 'Not Approved') s = 'Rejected';
            if (stats[s] !== undefined) stats[s]++;
            else stats.Pending++;
        });

        const total = reviewerDocs.length;
        setAnalyticsData({
            pie: {
                labels: ['Pending', 'Approved', 'Rejected'],
                datasets: [{ data: [stats.Pending, stats.Approved, stats.Rejected], backgroundColor: ['#ffc107', '#28a745', '#dc3545'] }]
            },
            bar: {
                labels: ['Pending', 'Approved', 'Rejected'],
                datasets: [{ label: 'Review Counts', data: [stats.Pending, stats.Approved, stats.Rejected], backgroundColor: ['#ffc107', '#28a745', '#dc3545'] }]
            },
            summary: stats,
            percentages: {
                pendingPct: total ? ((stats.Pending / total) * 100).toFixed(1) : 0,
                approvedPct: total ? ((stats.Approved / total) * 100).toFixed(1) : 0,
                rejectedPct: total ? ((stats.Rejected / total) * 100).toFixed(1) : 0
            }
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
    }, [documents, activeSection, calculateAnalytics, analyticsTypeFilter, analyticsStartDate, analyticsEndDate]);

    const handleSigningComplete = useCallback(async (docId, envId) => {
        try {
            const loadingMsg = document.createElement('div');
            loadingMsg.id = 'signing-loader';
            loadingMsg.innerHTML = `<div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);color:white;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:10000;font-family:sans-serif;"><div style="font-size:40px;margin-bottom:20px;">✍️</div><div style="font-size:24px;font-weight:bold;">Finalizing Signature...</div><div style="margin-top:10px;opacity:0.8;">Replacing original document with signed version...</div></div>`;
            document.body.appendChild(loadingMsg);
            const reviewerName = localStorage.getItem('username') || "Reviewer";
            await axios.post('/api/docusign/complete', {
                docId: docId,
                envelopeId: envId,
                reviewerName: reviewerName
            });

            const loader = document.getElementById('signing-loader');
            if (loader) document.body.removeChild(loader);

            alert("✅ Success! Document Signed & Updated.");
            fetchDocuments();

        } catch (err) {
            console.error("Error saving signed doc", err);
            const loader = document.getElementById('signing-loader');
            if (loader) document.body.removeChild(loader);
            alert("Signed document was created in DocuSign, but failed to save to database. Check console.");
        }
    }, [fetchDocuments]);

    useEffect(() => {
        const queryParams = new URLSearchParams(window.location.search);
        const event = queryParams.get('event');
        const docId = queryParams.get('docId');
        const envId = queryParams.get('envId');

        if (event === 'signing_complete' && docId && envId) {
            window.history.replaceState({}, document.title, "/reviewer-dashboard");
            handleSigningComplete(docId, envId);
        }
    }, [handleSigningComplete]);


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
        const reviewerIdentity = localStorage.getItem('email') || localStorage.getItem('username') || "Reviewer";
        if (newStatus === 'Approved') {
            const docToSign = documents.find(d => d._id === id);
            if (docToSign) {
                await handleDocuSign(docToSign);
                return;
            }
        }

        try {
            await axios.post('/api/documents/final-review', {
                id: id,
                status: newStatus,
                reviewerName: reviewerIdentity,
                rejectionReason: reason
            });
            alert(`Document marked as ${newStatus}`);
            fetchDocuments();
        } catch (err) {
            console.error(err);
            alert("Error updating status");
        }
    };

    const handleDocuSign = async (doc) => {
        try {
            const signerName = localStorage.getItem('username') || "Reviewer";
            const signerEmail = localStorage.getItem('email') || "reviewer@test.com";
            const res = await axios.post('/api/docusign/sign', {
                signerName: signerName,
                signerEmail: signerEmail,
                pdfUrl: doc.fileUrl,
                docId: doc._id
            });

            if (res.data.url) {
                // ✅ Standard Redirect (No overlapping windows)
                window.location.href = res.data.url;
            }
        } catch (err) {
            console.error(err);
            alert("Failed to start signing.");
        }
    };

    const handleRejectSubmit = () => {
        if (!rejectionReason.trim()) return alert("Reason required");
        handleStatusChange(rejectDocId, 'Not Approved', rejectionReason);
        setRejectDocId(null);
        setRejectionReason('');
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    const openSummaryModal = (summary) => {
        setSelectedSummary(summary || "No summary available yet.");
        setShowSummaryModal(true);
    };

    // ✅ NEW HELPER: Get Version Badge
    const renderVersionBadge = (doc) => {
        const v = doc.version || 1;
        const e = doc.extensionVersion || 0;
        const showV = v > 1;
        const showE = e > 0;

        if (!showV && !showE) return null;

        return (
            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                {showV && <span className="badge" style={{ background: '#6c757d', color: 'white', fontSize: '0.7rem', padding: '2px 5px' }}>V{v}</span>}
                {showE && <span className="badge" style={{ background: '#4f46e5', color: 'white', fontSize: '0.7rem', padding: '2px 5px' }}>E{e}</span>}
            </div>
        );
    };

    const checkUrgency = (doc) => {
        if (!doc.startDate || (doc.reviewStatus && doc.reviewStatus !== 'Pending')) return false;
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
                return <span className="badge" style={{ background: '#ff4444', color: 'white', fontSize: '0.75rem', display: 'block', width: 'fit-content', marginTop: '4px' }}>Starts in {diffDays} days!</span>;
            }
        }
        if (doc.expiryDate) {
            const end = new Date(doc.expiryDate);
            const diffTime = end - today;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays > 0 && diffDays <= 5) {
                return <span className="badge" style={{ background: '#ffbb33', color: 'black', fontSize: '0.75rem', display: 'block', width: 'fit-content', marginTop: '4px' }}>Expires in {diffDays} days</span>;
            }
            if (diffDays < 0) {
                return <span className="badge" style={{ background: '#212121', color: 'white', fontSize: '0.75rem', display: 'block', width: 'fit-content', marginTop: '4px' }}>EXPIRED</span>;
            }
        }
        return null;
    };

    const handleExtensionDecision = async (doc, decision) => {
        try {
            await axios.post('/api/documents/extend-approve', {
                id: doc._id,
                status: decision
            });
            alert(`Extension ${decision}`);
            fetchDocuments();
        } catch (err) { alert("Error processing extension"); }
    };

    const renderStatusBadge = (status) => {
        const currentStatus = status || 'Pending';
        if (currentStatus === 'Approved') {
            return (
                <span className="status-badge approved">
                    <i className="fas fa-check-circle"></i> Approved
                </span>
            );
        } else if (currentStatus === 'Not Approved' || currentStatus === 'Rejected') {
            return (
                <span className="status-badge rejected">
                    <i className="fas fa-times-circle"></i> Rejected
                </span>
            );
        } else {
            return (
                <span className="status-badge pending">
                    <i className="fas fa-clock"></i> Pending
                </span>
            );
        }
    };

    const getReviewerDocs = (mode) => {
        // 1. Get all docs that have passed L1 (Approver)
        let docs = documents.filter(doc => doc.status === 'Approved');

        const getStatus = (d) => d.reviewStatus || 'Pending';

        if (mode === 'approvals') {
            if (filterTab === 'Pending') {
                docs = docs.filter(doc => getStatus(doc) === 'Pending');
            }
            else if (filterTab === 'Approved') {
                docs = docs.filter(doc => getStatus(doc) === 'Approved');
            }
            else if (filterTab === 'Not Approved') {
                docs = docs.filter(doc => getStatus(doc) === 'Not Approved' || getStatus(doc) === 'Rejected');
            }
        } else if (mode === 'history') {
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
                    const status = doc.reviewStatus || 'Pending'; // Default to Pending if field is missing
                    
                    if (historyL2Filter === 'Pending') return status === 'Pending';
                    if (historyL2Filter === 'Approved') return status === 'Approved';
                    if (historyL2Filter === 'Not Approved' || historyL2Filter === 'Rejected') {
                        return status === 'Not Approved' || status === 'Rejected';
                    }
                    return status === historyL2Filter;
                });
            }
        }

        if (typeFilter) docs = docs.filter(doc => (doc.documentType || 'General') === typeFilter);
        if (dateFilter) docs = docs.filter(doc => {
            const docDate = new Date(doc.createdAt || Date.now()).toISOString().split('T')[0];
            return docDate === dateFilter;
        });

        return docs.sort((a, b) => {
            // 🚀 PRIORITY: Show Pending Extensions FIRST
            if (a.extensionStatus === 'Pending' && b.extensionStatus !== 'Pending') return -1;
            if (a.extensionStatus !== 'Pending' && b.extensionStatus === 'Pending') return 1;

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
        <div className="reviewer-container">
            <aside className="reviewer-sidebar">
                <div>
                    <div className="reviewer-info-display">
                        <i className="fas fa-id-badge"></i>
                        <div className="reviewer-info-text">
                            <span className="reviewer-id-label">ROLE</span>
                            <span style={{ fontWeight: 800 }}>Reviewer</span>
                        </div>
                    </div>
                    <h3><i className="fas fa-user-shield"></i> Reviewer Dashboard</h3>
                    <ul className="sidebar-menu">
                        <li>
                            <button className={activeSection === 'approvals' ? 'active' : ''} onClick={() => setActiveSection('approvals')}>
                                <i className="fas fa-clipboard-list"></i> Approvals
                            </button>
                        </li>
                        <li>
                            <button className={activeSection === 'history' ? 'active' : ''} onClick={() => setActiveSection('history')}>
                                <i className="fas fa-history"></i> History
                            </button>
                        </li>
                        <li>
                            <button className={activeSection === 'analytics' ? 'active' : ''} onClick={() => setActiveSection('analytics')}>
                                <i className="fas fa-chart-pie"></i> Analytics
                            </button>
                        </li>
                    </ul>
                </div>
                <div className="sidebar-footer">
                    <ul className="sidebar-menu">
                        <li>
                            <button className={activeSection === 'help' ? 'active' : ''} onClick={() => setActiveSection('help')}>
                                <i className="fas fa-question-circle"></i> Help
                            </button>
                        </li>
                        <li>
                            <button onClick={() => setShowLogoutConfirm(true)}>
                                <i className="fas fa-sign-out-alt"></i> Logout
                            </button>
                        </li>
                    </ul>
                </div>
            </aside>

            <main className="reviewer-content">

                {/* APPROVALS SECTION */}
                {activeSection === 'approvals' && (
                    <div className="dashboard-section active">
                        <div className="reviewer-card">
                            <div className="card-header">
                                <h3>{filterTab} Reviews ({getReviewerDocs('approvals').length})</h3>
                                <button className="btn btn-primary" onClick={fetchDocuments}><i className="fas fa-sync-alt"></i> Refresh</button>
                            </div>

                            <div className="tabs">
                                {['Pending', 'Approved', 'Not Approved'].map(status => (
                                    <div key={status} className={`tab ${filterTab === status ? 'active' : ''}`} onClick={() => setFilterTab(status)}>
                                        {status === 'Not Approved' ? 'Rejected' : status}
                                    </div>
                                ))}
                            </div>

                            <div className="table-wrapper">
                                <table className="reviewer-table">
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Ver</th> {/* ✅ NEW Version Column */}
                                            <th>Type
                                                <select className="header-filter-control" onChange={(e) => setTypeFilter(e.target.value)} value={typeFilter}>
                                                    <option value="">All</option>
                                                    <option value="Contract">Contract</option>
                                                    {/* options */}
                                                    <option value="Other">Other</option>
                                                </select>
                                            </th>
                                            <th>Uploaded By</th>
                                            <th>Uploaded On</th>
                                            <th>Approved By</th>
                                            <th>L1 Approved At</th>
                                            <th>Review Status</th>
                                            {filterTab === 'Not Approved' && <th>Reason</th>}
                                            <th>Expiry / Requests</th>
                                            <th>AI Summary</th>
                                            {filterTab === 'Pending' && <th>Action</th>}
                                            <th>View/Download</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {getReviewerDocs('approvals').length === 0 ? <tr><td colSpan="15" style={{ textAlign: 'center', padding: '40px' }}>No documents found in this section.</td></tr> :
                                            getReviewerDocs('approvals').map(doc => {
                                                const isUrgent = checkUrgency(doc);
                                                return (
                                                    <tr key={doc._id} style={{
                                                        backgroundColor: isUrgent ? '#fff0f0' : 'inherit',
                                                        borderLeft: isUrgent ? '5px solid #dc3545' : 'none'
                                                    }}>
                                                        <td style={{ fontWeight: 600 }}>{doc.fileName}</td>

                                                        {/* ✅ Display Version Badge */}
                                                        <td>{renderVersionBadge(doc) || '-'}</td>

                                                        <td><span className="badge" style={{ background: '#f1f5f9', color: '#444' }}>{doc.documentType || 'General'}</span></td>
                                                        <td>{doc.owner}</td>
                                                        <td style={{ fontSize: '0.8rem' }}>{formatDate(doc.createdAt)}</td>
                                                        <td style={{ fontWeight: 500 }}>{doc.approver || 'Unknown'}</td>
                                                        <td style={{ fontSize: '0.85rem', color: '#333' }}>
                                                            {doc.l1ApprovedAt ? new Date(doc.l1ApprovedAt).toLocaleString() : '-'}
                                                        </td>
                                                        <td>{renderStatusBadge(doc.reviewStatus)}</td>
                                                        {filterTab === 'Not Approved' && (
                                                            <td style={{ maxWidth: '200px', color: '#dc3545', fontSize: '0.9em' }}>
                                                                {doc.rejectionReason || "No reason"}
                                                            </td>
                                                        )}
                                                        <td>
                                                            {/* Show Current Date */}
                                                            <div style={{ fontWeight: 'bold', color: '#555' }}>{formatDate(doc.expiryDate)}</div>

                                                            {doc.startDate && <div style={{ fontSize: '0.8em', color: '#888' }}>Starts: {formatDate(doc.startDate)}</div>}

                                                            {/* SHOW PENDING REQUEST */}
                                                            {doc.extensionStatus === 'Pending' && (
                                                                <div style={{ marginTop: '8px', backgroundColor: '#fff3cd', padding: '8px', borderRadius: '5px', border: '1px solid #ffeeba' }}>
                                                                    <div style={{ color: '#856404', fontSize: '0.75rem', marginBottom: '5px' }}>
                                                                        <strong>Extension Req:</strong><br />
                                                                        {formatDate(doc.requestedNewExpiryDate)}
                                                                    </div>
                                                                    <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                                                                        <button onClick={() => handleExtensionDecision(doc, 'Approved')} className="btn btn-sm btn-primary" style={{ padding: '2px 6px' }}><i className="fas fa-check"></i></button>
                                                                        <button onClick={() => handleExtensionDecision(doc, 'Rejected')} className="btn btn-sm btn-danger" style={{ padding: '2px 6px' }}><i className="fas fa-times"></i></button>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}>
                                                                <i className="fas fa-robot"></i> Summary
                                                            </button>
                                                        </td>
                                                        {filterTab === 'Pending' && (
                                                            <td>
                                                                <select
                                                                    className="select-status"
                                                                    disabled={(doc.reviewStatus || 'Pending') !== 'Pending'}
                                                                    value={doc.reviewStatus || 'Pending'}
                                                                    onChange={(e) => {
                                                                        if (e.target.value === 'Approved') handleStatusChange(doc._id, 'Approved');
                                                                        if (e.target.value === 'Not Approved') setRejectDocId(doc._id);
                                                                    }}
                                                                >
                                                                    <option value="Pending">Pending</option>
                                                                    <option value="Approved">Approve</option>
                                                                    <option value="Not Approved">Reject</option>
                                                                </select>
                                                            </td>
                                                        )}
                                                        <td>
                                                            <button className="btn btn-icon btn-view" onClick={() => setPreviewDoc(doc)} title="View PDF"><i className="fas fa-eye"></i></button>
                                                            <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-icon btn-download" title="Download"><i className="fas fa-download"></i></a>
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

                {/* HISTORY SECTION */}
                {activeSection === 'history' && (
                    <div className="dashboard-section active">
                        <div className="card">
                            <div className="card-header">
                                <h3>My Reviewed Documents</h3>
                                <button className="btn btn-primary" onClick={fetchDocuments}><i className="fas fa-sync-alt"></i> Refresh</button>
                            </div>
                            
                            {/* ✅ ADVANCED FILTER BAR */}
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
                                    <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L2 Status:</label>
                                    <select className="form-control" value={historyL2Filter} onChange={(e) => setHistoryL2Filter(e.target.value)} style={{ width: '120px', margin: 0, padding: '6px 10px' }}>
                                        <option value="All">All</option>
                                        <option value="Pending">Pending</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Not Approved">Rejected</option>
                                    </select>
                                </div>
                                <button className="btn btn-sm btn-secondary" style={{ padding: '8px 16px' }} onClick={() => { setHistorySearchTerm(''); setHistoryCategoryFilter('All'); setHistoryDateFilter(''); setHistoryExpiryFilter('All'); setHistoryL2Filter('All'); }}>Reset</button>
                            </div>

                            <div className="table-wrapper">
                                <table className="reviewer-table">
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Ver</th> {/* ✅ NEW */}
                                            <th>Type</th>
                                            <th>Uploaded By</th>
                                            <th>Uploaded On</th>
                                            <th>Expiry Date</th>
                                            <th>Approved By</th>
                                            <th>L1 Approved At</th>
                                            <th>Reviewed By</th>
                                            <th>Reviewed At</th>
                                            <th>Status</th>
                                            <th>AI Summary</th>
                                            <th>View/Download</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {getReviewerDocs('history').length === 0 ? <tr><td colSpan="11">No history found.</td></tr> :
                                            getReviewerDocs('history').map(doc => (
                                                <tr key={doc._id}>
                                                    <td>{doc.fileName}</td>

                                                    {/* ✅ Display Version Badge */}
                                                    <td>{renderVersionBadge(doc) || '-'}</td>

                                                    <td><span className="badge" style={{ background: '#e2e6ea', color: '#333' }}>{doc.documentType || 'General'}</span></td>
                                                    <td style={{ fontWeight: 500 }}>{doc.owner || '-'}</td> {/* ✅ NEW OWNER COLUMN */}
                                                    <td>{formatDate(doc.createdAt)}</td>
                                                    <td>
                                                        <div style={{ fontWeight: 'bold', color: '#555' }}>
                                                            {formatDate(doc.expiryDate)}
                                                        </div>
                                                        {doc.startDate && (
                                                            <div style={{ fontSize: '0.8em', color: '#888' }}>
                                                                Starts: {formatDate(doc.startDate)}
                                                            </div>
                                                        )}
                                                        {getUrgencyLabel(doc)}
                                                    </td>
                                                    <td>{doc.approver || '-'}</td>
                                                    <td style={{ fontSize: '0.85rem', color: '#333' }}>{doc.l1ApprovedAt ? new Date(doc.l1ApprovedAt).toLocaleString() : '-'}</td>
                                                    <td>{doc.reviewer || '-'}</td>
                                                    <td style={{ fontSize: '0.85rem', color: '#333' }}>{doc.l2ReviewedAt ? new Date(doc.l2ReviewedAt).toLocaleString() : '-'}</td>


                                                    <td>
                                                        {renderStatusBadge(doc.reviewStatus)}
                                                        {(doc.reviewStatus === 'Not Approved' || doc.reviewStatus === 'Rejected') && (
                                                            <div style={{ marginTop: '5px', fontSize: '0.85em', color: '#dc3545' }}>
                                                                Reason: {doc.rejectionReason}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}>
                                                            <i className="fas fa-robot"></i> Summary
                                                        </button>
                                                    </td>
                                                    <td>
                                                        <div style={{ display: 'flex', gap: '8px' }}>
                                                            <button className="btn btn-icon btn-view" style={{ background: '#4f46e5', color: 'white' }} onClick={() => setPreviewDoc(doc)} title="View PDF">
                                                                <i className="fas fa-eye"></i>
                                                            </button>
                                                            <button onClick={() => handleDownloadDoc(doc.fileUrl, doc.fileName)} className="btn btn-icon btn-download" style={{ background: '#f1f5f9', color: '#475569', border: 'none' }} title="Download">
                                                                <i className="fas fa-download"></i>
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

                {/* ANALYTICS SECTION */}
                {activeSection === 'analytics' && analyticsData && (
                    <div className="dashboard-section active">
                        <h2 style={{ fontWeight: 800, marginBottom: '30px', display: 'flex', alignItems: 'center', gap: '15px' }}>
                            <i className="fas fa-chart-pie" style={{ color: '#4f46e5' }}></i> Analytics Overview
                        </h2>

                        <div className="admin-filter-bar" style={{ display: 'flex', gap: '15px', marginBottom: '25px', padding: '15px 20px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', flexWrap: 'wrap', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Analytics Focus:</label>
                                <select className="form-control" value={analyticsTypeFilter} onChange={(e) => setAnalyticsTypeFilter(e.target.value)} style={{ width: '140px', margin: 0, padding: '6px 10px' }}>
                                    <option value="All">All Categories</option>
                                    <option value="Contract">Contracts</option>
                                    <option value="Agreement">Agreements</option>
                                    <option value="Invoice">Invoices</option>
                                    <option value="NDA">NDAs</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>From:</label>
                                <input type="date" className="form-control" value={analyticsStartDate} onChange={(e) => setAnalyticsStartDate(e.target.value)} style={{ width: '140px', margin: 0, padding: '6px 10px' }} />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>To:</label>
                                <input type="date" className="form-control" value={analyticsEndDate} onChange={(e) => setAnalyticsEndDate(e.target.value)} style={{ width: '140px', margin: 0, padding: '6px 10px' }} />
                            </div>

                            <button className="btn btn-sm btn-secondary" style={{ padding: '8px 16px' }} onClick={() => { setAnalyticsTypeFilter('All'); setAnalyticsStartDate(''); setAnalyticsEndDate(''); }}>Reset</button>

                            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className={`badge ${analyticsTypeFilter && analyticsTypeFilter !== 'All' ? 'badge-primary' : 'badge-secondary'}`} style={{ borderRadius: '20px', padding: '6px 15px' }}>
                                    <i className={`fas fa-${analyticsTypeFilter && analyticsTypeFilter !== 'All' ? 'filter' : 'chart-line'}`}></i> {analyticsTypeFilter && analyticsTypeFilter !== 'All' ? `${analyticsTypeFilter} Analysis` : 'Global Overview'}
                                </span>
                            </div>
                        </div>

                        <div className="stat-grid">
                            <div className="stat-card">
                                <div className="stat-icon" style={{ background: '#4f46e5' }}><i className="fas fa-file-invoice"></i></div>
                                <div>
                                    <p className="stat-title">Total Handled</p>
                                    <h3 className="stat-value">{Object.values(analyticsData.summary).reduce((a, b) => a + b, 0)}</h3>
                                </div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-icon" style={{ background: '#10b981' }}><i className="fas fa-check-circle"></i></div>
                                <div>
                                    <p className="stat-title">Approved</p>
                                    <h3 className="stat-value">{analyticsData.summary.Approved}</h3>
                                </div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-icon" style={{ background: '#ef4444' }}><i className="fas fa-times-circle"></i></div>
                                <div>
                                    <p className="stat-title">Rejected</p>
                                    <h3 className="stat-value">{analyticsData.summary.Rejected}</h3>
                                </div>
                            </div>
                        </div>

                        <div className="analytics-grid">
                            <div className="card chart-card">
                                <div className="chart-header-content">
                                    <i className="fas fa-chart-pie" style={{ color: '#ec4899' }}></i>
                                    <span>Review Distribution</span>
                                </div>
                                <div className="chart-container">
                                    <Pie
                                        data={analyticsData.pie}
                                        options={{
                                            maintainAspectRatio: false,
                                            plugins: {
                                                legend: { position: 'bottom', labels: { usePointStyle: true, padding: 20 } },
                                                tooltip: { backgroundColor: 'rgba(30, 41, 59, 0.9)', padding: 12 }
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                            <div className="card chart-card">
                                <div className="chart-header-content">
                                    <i className="fas fa-chart-bar" style={{ color: '#8b5cf6' }}></i>
                                    <span>Final Review Volume</span>
                                </div>
                                <div className="chart-container">
                                    <Bar
                                        data={analyticsData.bar}
                                        options={{
                                            maintainAspectRatio: false,
                                            scales: { y: { beginAtZero: true, grid: { display: false } }, x: { grid: { display: false } } },
                                            plugins: { legend: { display: false } },
                                            animation: { duration: 2000, easing: 'easeOutQuart' }
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* HELP SECTION */}
                {activeSection === 'help' && (
                    <div className="dashboard-section">
                        <div className="help-grid">
                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(79, 70, 229, 0.1)', color: 'var(--primary)' }}>
                                    <i className="fas fa-search"></i>
                                </div>
                                <h4>Vetting Protocol</h4>
                                <p>Review documents that have passed Level 1 vetting. Ensure final legal compliance before initiating the DocuSign signature process.</p>
                                <ul className="help-list">
                                    <li>Confirm L1 approval status</li>
                                    <li>Verify legal terminology</li>
                                    <li>Check cross-reference data</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--success)' }}>
                                    <i className="fas fa-pen-nib"></i>
                                </div>
                                <h4>DocuSign Security</h4>
                                <p>Your signatures are legally binding and synced with our blockchain registry. Ensure your credentials are secure before signing.</p>
                                <ul className="help-list">
                                    <li>Certificate of Completion</li>
                                    <li>Multi-factor authentication</li>
                                    <li>Encrypted payload delivery</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--warning)' }}>
                                    <i className="fas fa-exclamation-triangle"></i>
                                </div>
                                <h4>Risk Management</h4>
                                <p>Flag any document discrepancies immediately. Use the "Rejected" status with a detailed reason to trigger an audit trail.</p>
                                <ul className="help-list">
                                    <li>Identity mismatch flags</li>
                                    <li>Content alteration alerts</li>
                                    <li>Expiration threshold checks</li>
                                </ul>
                            </div>

                            <div className="help-card-premium">
                                <div className="help-icon-box" style={{ background: 'rgba(14, 165, 233, 0.1)', color: 'var(--secondary)' }}>
                                    <i className="fas fa-cubes"></i>
                                </div>
                                <h4>Registry Sync</h4>
                                <p>All reviewed decisions are recorded on the decentralized registry, creating an immutable history of document lineage.</p>
                                <ul className="help-list">
                                    <li>Decentralized auditing</li>
                                    <li>Epoch-based timestamping</li>
                                    <li>Node consensus verification</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                )}

            </main>

            {/* Document Preview Modal */}
            {previewDoc && (
                <div className="modal-overlay" onClick={() => setPreviewDoc(null)} style={{ zIndex: 3000, display: 'flex' }}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '60vw', maxWidth: '1200px', height: '90vh', padding: '0', borderRadius: '16px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                        <div style={{ padding: '16px 20px', background: 'white', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#1e293b' }}>Preview: {previewDoc.fileName}</h3>
                            <button onClick={() => setPreviewDoc(null)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: '#64748b' }}>&times;</button>
                        </div>
                        <div style={{ flex: 1, position: 'relative', width: '100%', minHeight: '80vh' }}>
                            <iframe
                                src={previewDoc.fileUrl}
                                title="Document Preview"
                                style={{ width: '100%', height: '100%', border: 'none', position: 'absolute', top: 0, left: 0 }}
                            />
                        </div>
                    </div>
                </div>
            )}



            {rejectDocId && (
                <div className="modal-overlay" style={{ display: 'flex' }}>
                    <div className="modal-content" style={{ maxWidth: '500px', height: 'auto' }}>
                        <div className="modal-header"><h3>Reason for Rejection</h3><button className="modal-close" onClick={() => setRejectDocId(null)}>&times;</button></div>
                        <textarea rows="5" style={{ width: '100%', padding: '0.5rem', margin: '1rem 0', border: '1px solid #ddd' }} value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} placeholder="Enter rejection reason..."></textarea>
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

export default ReviewerDashboard;
