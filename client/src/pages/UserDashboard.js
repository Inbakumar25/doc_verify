import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title } from 'chart.js';
import { Doughnut, Bar, Pie } from 'react-chartjs-2';
import './UserDashboard.css';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title);

function UserDashboard() {
  const navigate = useNavigate();

  // --- State Variables ---
  const [activeSection, setActiveSection] = useState('upload-section');
  const [documents, setDocuments] = useState([]);
  const [file, setFile] = useState(null);
  const [docType, setDocType] = useState("");

  // Start/End Date States
  const [startDate, setStartDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");

  // Drag & Drop State
  const [dragActive, setDragActive] = useState(false);

  // --- FILTER & SORT STATES ---
  const [filterType, setFilterType] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterExpiryRange, setFilterExpiryRange] = useState("All");
  const [filterL1Status, setFilterL1Status] = useState("All");
  const [filterL2Status, setFilterL2Status] = useState("All");

  const [archiveSearchTerm, setArchiveSearchTerm] = useState("");

  const [expirySort] = useState(null);
  const [loading, setLoading] = useState(false);

  const [uploadSuccess, setUploadSuccess] = useState('');
  const [lastUploadedDoc, setLastUploadedDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [selectedSummary, setSelectedSummary] = useState('');
  const [chartData, setChartData] = useState(null);
  const [analyticsTypeFilter, setAnalyticsTypeFilter] = useState("");
  const [analyticsStartDate, setAnalyticsStartDate] = useState("");
  const [analyticsEndDate, setAnalyticsEndDate] = useState("");


  // Extension Modal State
  const [showExtModal, setShowExtModal] = useState(false);
  const [extDoc, setExtDoc] = useState(null);
  const [newExtDate, setNewExtDate] = useState('');

  // Update/Version Modal States
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateDoc, setUpdateDoc] = useState(null);
  const [updateFile, setUpdateFile] = useState(null);
  const [updateStart, setUpdateStart] = useState("");
  const [updateExpiry, setUpdateExpiry] = useState("");

  const calculateAnalytics = useCallback(() => {
    const riskCounts = { Low: 0, Medium: 0, High: 0, Pending: 0 };
    const typeCounts = { Contract: 0, Agreement: 0, Invoice: 0, Other: 0 };
    const approverCounts = { Approved: 0, Rejected: 0, Pending: 0 };
    const reviewerCounts = { Approved: 0, Rejected: 0, Pending: 0 };

    const targetDocs = documents.filter(d => {
      // 1. Type Filter
      if (analyticsTypeFilter && d.documentType !== analyticsTypeFilter) return false;

      // 2. Date Range Filter
      if (analyticsStartDate || analyticsEndDate) {
        const docDate = new Date(d.createdAt);
        // Reset time part for accurate date comparison
        docDate.setHours(0, 0, 0, 0);

        if (analyticsStartDate) {
          const start = new Date(analyticsStartDate);
          start.setHours(0, 0, 0, 0);
          if (docDate < start) return false;
        }

        if (analyticsEndDate) {
          const end = new Date(analyticsEndDate);
          end.setHours(23, 59, 59, 999); // Include the whole end date
          if (docDate > end) return false;
        }
      }

      return true;
    });

    targetDocs.forEach(doc => {
      const score = doc.riskScore || 'Pending';
      if (riskCounts[score] !== undefined) riskCounts[score]++; else riskCounts['Pending']++;

      const type = doc.documentType || 'Other';
      if (typeCounts[type] !== undefined) typeCounts[type]++; else typeCounts['Other']++;

      let aStatus = doc.status || 'Pending';
      if (aStatus === 'Not Approved') aStatus = 'Rejected';
      if (approverCounts[aStatus] !== undefined) approverCounts[aStatus]++; else approverCounts.Pending++;

      // ✅ FIX: Only count L2 (Reviewer) stats for documents that passed L1
      if (doc.status === 'Approved') {
        let rStatus = doc.reviewStatus || 'Pending';
        if (rStatus === 'Not Approved') rStatus = 'Rejected';
        if (reviewerCounts[rStatus] !== undefined) reviewerCounts[rStatus]++; else reviewerCounts.Pending++;
      } else {
        // If not L1 approved, it's not even in the Reviewer's queue yet.
        // We don't increment anything here to keep L2 stats focused on the L2 pipeline.
      }
    });

    setChartData({
      riskDistribution: {
        labels: ['Low Risk', 'Medium Risk', 'High Risk', 'Pending'],
        datasets: [{ data: [riskCounts.Low, riskCounts.Medium, riskCounts.High, riskCounts.Pending], backgroundColor: ['#28a745', '#ffc107', '#dc3545', '#17a2b8'] }]
      },
      docTypes: {
        labels: Object.keys(typeCounts),
        datasets: [{ label: 'Documents', data: Object.values(typeCounts), backgroundColor: ['#4a67f0', '#9b59b6', '#e67e22', '#95a5a6'], borderRadius: 5 }]
      },
      approverStats: {
        labels: ['Approved', 'Rejected', 'Pending'],
        datasets: [{ label: 'Approver', data: [approverCounts.Approved, approverCounts.Rejected, approverCounts.Pending], backgroundColor: ['#28a745', '#dc3545', '#ffc107'], borderRadius: 5 }]
      },
      reviewerStats: {
        labels: ['Approved', 'Rejected', 'Pending'],
        datasets: [{ label: 'Reviewer', data: [reviewerCounts.Approved, reviewerCounts.Rejected, reviewerCounts.Pending], backgroundColor: ['#28a745', '#dc3545', '#ffc107'], borderRadius: 5 }]
      }
    });
  }, [documents, analyticsTypeFilter, analyticsStartDate, analyticsEndDate]);

  const fetchDocuments = useCallback(async () => {
    try {
      const username = localStorage.getItem('username');
      if (!username) return;
      const res = await axios.get(`/api/documents/my-docs?user=${username}`);
      setDocuments(res.data);
    } catch (err) {
      console.error("Error fetching docs", err);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
    const interval = setInterval(fetchDocuments, 5000);
    return () => clearInterval(interval);
  }, [fetchDocuments]);

  useEffect(() => {
    if (documents.length > 0) calculateAnalytics();
  }, [documents, calculateAnalytics]);


  const submitExtension = async () => {
    if (!newExtDate) return alert("Pick a date");
    try {
      await axios.post('/api/documents/extend-request', {
        id: extDoc._id,
        newDate: newExtDate
      });
      alert("Extension Request Sent to Reviewer!");
      setShowExtModal(false);
      setExtDoc(null);
      setNewExtDate('');
      fetchDocuments();
    } catch (err) {
      alert("Failed to send request");
    }
  };

  // --- DRAG & DROP HANDLERS ---
  const handleDrag = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault(); e.stopPropagation(); setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      if (e.dataTransfer.files[0].type === "application/pdf") setFile(e.dataTransfer.files[0]);
      else alert("Only PDF files are allowed!");
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) setFile(e.target.files[0]);
    setLastUploadedDoc(null);
  };

  const handleUpload = async () => {
    if (!file) return alert("Please select a file first!");
    if (!docType) return alert("Please select a Document Type!");

    const typesRequiringDate = ['Contract', 'Agreement', 'NDA'];
    if (typesRequiringDate.includes(docType)) {
      if (!startDate) return alert("Start Date is required for Contracts.");
      if (!expiryDate) return alert("Expiry Date is required for Contracts.");
      if (new Date(startDate) > new Date(expiryDate)) return alert("Error: Start Date cannot be later than Expiry Date!");
    }

    const currentUser = localStorage.getItem('username');
    if (!currentUser) return alert("Please log in again.");

    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('owner', currentUser);
    formData.append('documentType', docType);
    if (startDate) formData.append('startDate', startDate);
    if (expiryDate) formData.append('expiryDate', expiryDate);

    try {
      const res = await axios.post('/api/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setUploadSuccess('Document uploaded successfully!');
      setLastUploadedDoc(res.data.doc);
      setFile(null); setDocType(""); setStartDate(""); setExpiryDate("");
      setTimeout(() => setUploadSuccess(''), 5000);
      fetchDocuments();
    } catch (err) {
      alert("Upload Failed");
    } finally {
      setLoading(false);
    }
  };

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

  // Submit Updated Version
  const handleUpdateSubmit = async () => {
    if (!updateFile || !updateStart || !updateExpiry) return alert("All fields are required for update.");

    const formData = new FormData();
    formData.append('id', updateDoc._id);
    formData.append('file', updateFile);
    formData.append('startDate', updateStart);
    formData.append('expiryDate', updateExpiry);

    setLoading(true);
    try {
      await axios.post('/api/documents/update-version', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      alert("Document Updated Successfully! Sent for approval.");
      setShowUpdateModal(false);
      setUpdateDoc(null);
      setUpdateFile(null);
      fetchDocuments();
    } catch (err) {
      alert("Update Failed");
    } finally {
      setLoading(false);
    }
  };

  // ✅ BLOCKCHAIN VERIFICATION
  const handleVerifyChain = async (doc) => {
    try {
      const res = await axios.post('/api/documents/verify-chain', { id: doc._id });

      if (!res.data.success) {
        return alert(`⚠️ VERIFICATION NOTICE\n\n${res.data.message}`);
      }

      if (res.data.isMatch) {
        alert(`✅ BLOCKCHAIN VERIFIED!\n\nDocument is secured on the blockchain.\nHash Match: ${res.data.chainHash}`);
      } else {
        alert(`❌ VERIFICATION FAILED!\n\nBlockchain Hash: ${res.data.chainHash}\nDatabase Hash: ${res.data.dbHash}`);
      }
    } catch (err) {
      alert("Verification Error: " + (err.response?.data?.message || err.message));
    }
  };

  // Check if Update Button should be enabled
  const canUpdate = (doc) => {
    const today = new Date();
    // Condition 1: Rejected
    const isRejected = doc.status === 'Rejected' || doc.status === 'Not Approved' || doc.reviewStatus === 'Not Approved' || doc.reviewStatus === 'Rejected';
    // Condition 2: Expired
    const isExpired = doc.expiryDate && new Date(doc.expiryDate) < today;

    // Condition 3: Expiring Soon (Next 5 days)
    let expiresSoon = false;
    if (doc.expiryDate) {
      const diff = new Date(doc.expiryDate) - today;
      const diffDays = Math.ceil(diff / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays <= 5) expiresSoon = true;
    }
    return isRejected || isExpired || expiresSoon;
  };

  // --- FILTER & SORT LOGIC ---
  const getFilteredDocuments = () => {
    let filtered = documents.filter(doc => {
      // Category Filter
      const typeMatch = filterType ? doc.documentType === filterType : true;

      // Upload Date Filter
      let uploadDateMatch = true;
      if (filterDate) {
        const docDate = new Date(doc.createdAt).toISOString().split('T')[0];
        uploadDateMatch = docDate === filterDate;
      }

      // Expiration Range Filter
      let expiryMatch = true;
      if (filterExpiryRange !== "All") {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const expiry = doc.expiryDate ? new Date(doc.expiryDate) : null;

        if (filterExpiryRange === "Expired") {
          expiryMatch = expiry && expiry < today;
        } else if (filterExpiryRange === "Soon") {
          if (expiry) {
            const diffDays = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
            expiryMatch = diffDays >= 0 && diffDays <= 30;
          } else {
            expiryMatch = false;
          }
        } else if (filterExpiryRange === "Active") {
          expiryMatch = expiry && expiry >= today;
        }
      }

      // L1 (Approver) Filter
      let l1Match = true;
      if (filterL1Status !== "All") {
        const status = doc.status || 'Pending';
        const displayStatus = status === 'Not Approved' ? 'Rejected' : status;
        l1Match = displayStatus === filterL1Status;
      }

      // L2 (Reviewer) Filter
      let l2Match = true;
      if (filterL2Status !== "All") {
        const status = doc.reviewStatus || 'Pending';
        const displayStatus = status === 'Not Approved' ? 'Rejected' : status;
        l2Match = displayStatus === filterL2Status;
      }

      const searchLower = (archiveSearchTerm || "").toLowerCase().trim();
      const fNameStr = (doc.fileName || "").toLowerCase();
      const oNameStr = (doc.owner || "").toLowerCase();
      const matchesSearch = fNameStr.includes(searchLower) || oNameStr.includes(searchLower);

      return typeMatch && uploadDateMatch && expiryMatch && l1Match && l2Match && matchesSearch;
    });

    const today = new Date();

    // ✅ Logic: Expiring Soon (Soonest first - ASC), Active (Latest expiry first - DESC)
    if (filterExpiryRange === "Soon") {
      return filtered.sort((a, b) => {
        if (!a.expiryDate) return 1; if (!b.expiryDate) return -1;
        return new Date(a.expiryDate) - new Date(b.expiryDate);
      });
    } else if (filterExpiryRange === "Active") {
      return filtered.sort((a, b) => {
        if (!a.expiryDate) return 1; if (!b.expiryDate) return -1;
        return new Date(b.expiryDate) - new Date(a.expiryDate);
      });
    }

    if (expirySort === 'asc') {
      return filtered.sort((a, b) => {
        if (!a.expiryDate) return 1; if (!b.expiryDate) return -1;
        const dateA = new Date(a.expiryDate); const dateB = new Date(b.expiryDate);
        const isExpiredA = dateA < today; const isExpiredB = dateB < today;
        if (isExpiredA && !isExpiredB) return 1;
        if (!isExpiredA && isExpiredB) return -1;
        return dateA - dateB;
      });
    } else if (expirySort === 'desc') {
      return filtered.sort((a, b) => {
        if (!a.expiryDate) return 1; if (!b.expiryDate) return -1;
        return new Date(b.expiryDate) - new Date(a.expiryDate);
      });
    } else {
      return filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString();
  };


  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  const openSummaryModal = (summary) => {
    setSelectedSummary(summary || "No summary available yet.");
    setShowSummaryModal(true);
  };


  const renderVersionBadge = (doc) => {
    const v = doc.version || 1;
    const e = doc.extensionVersion || 0;

    // Logic: Hide V1. Show V2+. Show E1+.
    const showV = v > 1;
    const showE = e > 0;

    if (!showV && !showE) return null; // Clean look for standard docs

    return (
      <span className="badge" style={{ background: '#6c757d', color: 'white', fontSize: '0.75rem', padding: '4px 6px' }}>
        {showV && `V${v} `}
        {showE && `E${e}`}
      </span>
    );
  };
  return (
    <div className="dashboard">
      <div className="sidebar">
        <div>
          <div className="user-info-display">
            <i className="fas fa-user-circle" style={{ fontSize: '1.5rem', color: '#10b981' }}></i>
            <div className="user-info-text">
              <span className="user-id-label">Role</span>
              <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>User Panel</span>
            </div>
          </div>
          <h3><i className="fas fa-cube"></i> Document Portal</h3>
          <ul className="sidebar-menu">
            <li>
              <button className={activeSection === 'upload-section' ? 'active' : ''} onClick={() => setActiveSection('upload-section')}>
                <i className="fas fa-cloud-upload-alt"></i> Upload & Process
              </button>
            </li>
            <li>
              <button className={activeSection === 'status-section' ? 'active' : ''} onClick={() => setActiveSection('status-section')}>
                <i className="fas fa-list-ul"></i> Tracking Status
              </button>
            </li>
            <li>
              <button className={activeSection === 'analytics-section' ? 'active' : ''} onClick={() => setActiveSection('analytics-section')}>
                <i className="fas fa-chart-line"></i> Analytics Hub
              </button>
            </li>
          </ul>
        </div>
        <div>
          <ul className="sidebar-menu">
            <li><button onClick={handleLogout} style={{ color: '#f87171' }}><i className="fas fa-sign-out-alt"></i> Sign Out</button></li>
          </ul>
        </div>
      </div>

      <div className="main-content">
        {/* 1. UPLOAD SECTION */}
        {activeSection === 'upload-section' && (
          <div className="dashboard-section">
            <div className="card">
              <div className="upload-container">
                <h2><i className="fas fa-file-medical" style={{ color: '#4f46e5', marginRight: '10px' }}></i> Secure Document Upload</h2>
                {uploadSuccess && <div className="alert alert-success" style={{ borderRadius: '12px', marginBottom: '20px' }}>{uploadSuccess}</div>}

                <div
                  className={`upload-area ${dragActive ? 'drag-active' : ''}`}
                  onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                  onClick={() => document.getElementById('fileInput').click()}
                >
                  <i className="fas fa-file-pdf upload-icon"></i>
                  <p style={{ fontSize: '1.2rem', fontWeight: '800', color: '#1e293b' }}>{file ? file.name : "Drag & Drop PDF Archive"}</p>
                  <p className="text-muted" style={{ fontWeight: '500' }}>or click to browse local files</p>
                  <input id="fileInput" type="file" onChange={handleFileChange} accept=".pdf" style={{ display: 'none' }} />
                </div>

                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginTop: '30px' }}>
                  <div className="form-group">
                    <label style={{ fontWeight: '700', color: '#475569' }}>Category</label>
                    <select className="form-control" value={docType} onChange={(e) => setDocType(e.target.value)}>
                      <option value="">-- Select --</option>
                      <option value="Contract">Contract</option>
                      <option value="Agreement">Agreement</option>
                      <option value="Invoice">Invoice</option>
                      <option value="NDA">NDA</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label style={{ fontWeight: '700', color: '#475569' }}>Start Date</label>
                    <input type="date" className="form-control" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>

                  <div className="form-group">
                    <label style={{ fontWeight: '700', color: '#475569' }}>End Date</label>
                    <input type="date" className="form-control" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                  </div>
                </div>

                <div style={{ marginTop: '30px', textAlign: 'center' }}>
                  <button className="btn btn-primary" style={{ padding: '14px 40px', fontSize: '1rem' }} onClick={handleUpload} disabled={loading}>
                    {loading ? <span className="spinner-border spinner-border-sm"></span> : <span><i className="fas fa-cloud-upload-alt"></i> Upload Document</span>}
                  </button>
                </div>

                {lastUploadedDoc && (
                  <div className="analysis-result-container">
                    <div className="card" style={{ borderLeft: '6px solid #4f46e5', background: '#f8fafc' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                        <h4 style={{ margin: 0, fontWeight: 800 }}><i className="fas fa-microchip"></i> AI Integrity Report</h4>
                        <span className={`badge badge-${lastUploadedDoc.riskScore.toLowerCase()}`} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>Risk: {lastUploadedDoc.riskScore}</span>
                      </div>
                      <div dangerouslySetInnerHTML={{ __html: lastUploadedDoc.aiSummary }} style={{ lineHeight: '1.6', fontSize: '0.95rem' }} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. STATUS SECTION */}
        {activeSection === 'status-section' && (
          <div className="dashboard-section">
            <div className="card">
              <div className="card-header">
                <h3><i className="fas fa-search"></i> Document Archive</h3>
                <div style={{ display: 'flex', gap: '15px' }}>
                  <button className="btn btn-primary" onClick={fetchDocuments} style={{ padding: '8px 16px', fontSize: '0.85rem' }}><i className="fas fa-sync"></i> Sync Data</button>
                </div>
              </div>

              <div className="filter-bar" style={{ display: 'flex', gap: '15px', padding: '15px', background: '#f8f9fa', borderRadius: '8px', marginBottom: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Search:</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Document or owner..."
                    value={archiveSearchTerm}
                    onChange={(e) => setArchiveSearchTerm(e.target.value)}
                    style={{ width: '180px', margin: 0, padding: '6px 10px' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>Category:</label>
                  <select className="form-control" value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ width: '150px' }}>
                    <option value="">All</option>
                    <option value="Contract">Contract</option>
                    <option value="Agreement">Agreement</option>
                    <option value="Invoice">Invoice</option>
                    <option value="NDA">NDA</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="date-filter-group" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}><i className="fas fa-calendar-alt" style={{ color: '#4f46e5' }}></i> Upload Date:</label>
                  <input
                    type="date"
                    className="form-control date-picker-premium"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                    style={{ width: '180px', margin: 0, cursor: 'pointer' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>Expiration:</label>
                  <select className="form-control" value={filterExpiryRange} onChange={(e) => setFilterExpiryRange(e.target.value)} style={{ width: '150px', margin: 0 }}>
                    <option value="All">All Status</option>
                    <option value="Active">Active</option>
                    <option value="Soon">Expiring Soon</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L1 Status:</label>
                  <select className="form-control" value={filterL1Status} onChange={(e) => setFilterL1Status(e.target.value)} style={{ width: '130px', margin: 0 }}>
                    <option value="All">All</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#475569' }}>L2 Status:</label>
                  <select className="form-control" value={filterL2Status} onChange={(e) => setFilterL2Status(e.target.value)} style={{ width: '130px', margin: 0 }}>
                    <option value="All">All</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <button
                  className="btn-reset-filters"
                  onClick={() => {
                    setFilterType("");
                    setFilterExpiryRange("All");
                    setFilterDate("");
                    setFilterL1Status("All");
                    setFilterL2Status("All");
                    setArchiveSearchTerm("");
                  }}
                  style={{ marginLeft: 'auto', background: '#f1f5f9', border: '1px solid #e2e8f0', padding: '6px 12px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '600', color: '#64748b', cursor: 'pointer' }}
                >
                  <i className="fas fa-sync-alt"></i> Reset
                </button>
              </div>

              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Filename</th>
                      <th>Category</th>
                      <th>Created</th>
                      <th>Expires</th>
                      <th>Risk</th>
                      <th>Summary</th>
                      <th>Approval</th>
                      <th>Blockchain</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {getFilteredDocuments().length === 0 ? (
                      <tr><td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>No records found in current view.</td></tr>
                    ) : (
                      getFilteredDocuments().map((doc) => {
                        const isExpired = doc.expiryDate && new Date(doc.expiryDate) < new Date();
                        return (
                          <tr key={doc._id}>
                            <td style={{ fontWeight: '600' }}>{doc.fileName} {renderVersionBadge(doc)}</td>
                            <td><span style={{ color: '#64748b', fontSize: '0.85rem' }}>{doc.documentType}</span></td>
                            <td style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{formatDate(doc.createdAt)}</td>
                            <td style={{ fontWeight: '700', color: isExpired ? '#ef4444' : '#475569' }}>
                              {formatDate(doc.expiryDate)}
                              {isExpired && <span style={{ marginLeft: '5px', color: '#ef4444', fontSize: '0.65rem' }}>EXPIRED</span>}
                            </td>
                            <td><span className={`badge badge-${doc.riskScore.toLowerCase()}`}>{doc.riskScore}</span></td>
                            <td><button onClick={() => openSummaryModal(doc.aiSummary)} style={{ background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: '700' }}><i className="fas fa-file-alt"></i> View</button></td>
                            <td>
                              <div style={{ fontSize: '0.75rem' }}>
                                <div>L1: <span className={`badge badge-${doc.status.toLowerCase()}`}>{doc.status}</span></div>
                                <div style={{ marginTop: '4px' }}>
                                  L2:{' '}
                                  {doc.status === 'Rejected' ? (
                                    <span style={{ color: '#94a3b8', fontWeight: 'bold' }}>-</span>
                                  ) : (
                                    <span className={`badge badge-${(doc.reviewStatus || 'Pending').toLowerCase()}`}>
                                      {doc.reviewStatus || 'Pending'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td>
                              {doc.blockchainHash ?
                                <button
                                  onClick={() => handleVerifyChain(doc)}
                                  className="btn-verify-badge"
                                >
                                  <i className="fas fa-shield-check"></i> Verify
                                </button> :
                                <span style={{ color: '#f59e0b', fontSize: '0.8rem' }}><i className="fas fa-spinner fa-spin"></i> Syncing...</span>
                              }
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                <button onClick={() => setPreviewDoc(doc)} className="btn-no-style" title="Preview" style={{ color: '#4f46e5', background: 'none', border: 'none', padding: 0 }}>
                                  <i className="fas fa-eye"></i>
                                </button>
                                <button onClick={() => handleDownloadDoc(doc.fileUrl, doc.fileName)} className="btn-no-style" title="Download" style={{ color: '#64748b', background: 'none', border: 'none', padding: 0 }}>
                                  <i className="fas fa-download"></i>
                                </button>

                                {doc.expiryDate && (
                                  <button
                                    onClick={() => {
                                      if (doc.status === 'Approved' && doc.reviewStatus === 'Approved') {
                                        setExtDoc(doc);
                                        setShowExtModal(true);
                                      }
                                    }}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: (doc.status === 'Approved' && doc.reviewStatus === 'Approved') ? '#f59e0b' : '#cbd5e1',
                                      cursor: (doc.status === 'Approved' && doc.reviewStatus === 'Approved') ? 'pointer' : 'not-allowed',
                                      padding: 0
                                    }}
                                    title="Request Extension"
                                  >
                                    <i className="fas fa-clock"></i>
                                  </button>
                                )}

                                {canUpdate(doc) && (
                                  <button
                                    onClick={() => {
                                      setUpdateDoc(doc);
                                      setUpdateStart(doc.startDate ? doc.startDate.split('T')[0] : "");
                                      setUpdateExpiry(doc.expiryDate ? doc.expiryDate.split('T')[0] : "");
                                      setShowUpdateModal(true);
                                    }}
                                    style={{ background: 'transparent', border: 'none', color: '#0ea5e9', cursor: 'pointer', padding: 0 }}
                                    title="New Version"
                                  >
                                    <i className="fas fa-sync-alt"></i>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ANALYTICS SECTION */}
        {activeSection === 'analytics-section' && chartData && (
          <div className="dashboard-section">
            <h2 style={{ fontWeight: 800, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
              <i className="fas fa-brain" style={{ color: '#4f46e5' }}></i> Intelligence Hub
            </h2>

            <div style={{ display: 'flex', gap: '20px', marginBottom: '25px', alignItems: 'center', background: 'rgba(255, 255, 255, 0.6)', padding: '15px 25px', borderRadius: '20px', border: '1px solid #e2e8f0', backdropFilter: 'blur(10px)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="help-icon-box" style={{ width: '35px', height: '35px', fontSize: '0.9rem', background: 'rgba(79, 70, 229, 0.1)', color: 'var(--primary)', marginBottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '10px' }}>
                  <i className="fas fa-filter"></i>
                </div>
                <span style={{ fontWeight: '700', color: '#475569', fontSize: '0.9rem' }}>Analytics Focus:</span>
              </div>
              <select
                className="form-control"
                style={{ width: '220px', margin: 0, padding: '8px 15px', borderRadius: '12px', fontWeight: '600', border: '1.5px solid #cbd5e1' }}
                value={analyticsTypeFilter}
                onChange={(e) => setAnalyticsTypeFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                <option value="Contract">Contracts</option>
                <option value="Agreement">Agreements</option>
                <option value="Invoice">Invoices</option>
                <option value="NDA">NDAs</option>
                <option value="Other">Other</option>
              </select>

              {/* ✅ NEW: Date Range Filters for Analytics */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>From:</label>
                <input
                  type="date"
                  className="form-control"
                  style={{ width: '140px', margin: 0, padding: '8px 12px', borderRadius: '12px', fontWeight: '600', border: '1.5px solid #cbd5e1' }}
                  value={analyticsStartDate}
                  onChange={(e) => setAnalyticsStartDate(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: '#64748b' }}>To:</label>
                <input
                  type="date"
                  className="form-control"
                  style={{ width: '140px', margin: 0, padding: '8px 12px', borderRadius: '12px', fontWeight: '600', border: '1.5px solid #cbd5e1' }}
                  value={analyticsEndDate}
                  onChange={(e) => setAnalyticsEndDate(e.target.value)}
                />
              </div>
              <button
                className="btn-reset-filters"
                onClick={() => {
                  setAnalyticsTypeFilter("");
                  setAnalyticsStartDate("");
                  setAnalyticsEndDate("");
                }}
                style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', padding: '8px 15px', borderRadius: '12px', fontSize: '0.85rem', fontWeight: '600', color: '#64748b', cursor: 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '5px' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#f1f5f9'; }}
              >
                <i className="fas fa-sync-alt"></i> Reset
              </button>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className={`badge ${analyticsTypeFilter ? 'badge-primary' : 'badge-secondary'}`} style={{ borderRadius: '20px', padding: '6px 15px' }}>
                  <i className={`fas fa-${analyticsTypeFilter ? 'filter' : 'chart-line'}`}></i> {analyticsTypeFilter ? `${analyticsTypeFilter} Mode` : 'System Global Overview'}
                </span>
              </div>
            </div>

            {/* DATA SNAPSHOT GRID */}
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#4f46e5' }}><i className="fas fa-file-invoice"></i></div>
                <div>
                  <div className="stat-title">Total Documents</div>
                  <div className="stat-value">
                    {analyticsTypeFilter ? documents.filter(d => d.documentType === analyticsTypeFilter).length : documents.length}
                  </div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#f59e0b' }}><i className="fas fa-clock"></i></div>
                <div>
                  <div className="stat-title">Pending L1</div>
                  <div className="stat-value">
                    {documents.filter(d => d.status === 'Pending' && (!analyticsTypeFilter || d.documentType === analyticsTypeFilter)).length}
                  </div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#10b981' }}><i className="fas fa-check-double"></i></div>
                <div>
                  <div className="stat-title">Fully Approved</div>
                  <div className="stat-value">
                    {documents.filter(d => d.status === 'Approved' && d.reviewStatus === 'Approved' && (!analyticsTypeFilter || d.documentType === analyticsTypeFilter)).length}
                  </div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#ef4444' }}><i className="fas fa-exclamation-triangle"></i></div>
                <div>
                  <div className="stat-title">Requests Rejected</div>
                  <div className="stat-value">
                    {documents.filter(d => (d.status === 'Rejected' || d.reviewStatus === 'Not Approved') && (!analyticsTypeFilter || d.documentType === analyticsTypeFilter)).length}
                  </div>
                </div>
              </div>
            </div>
            <div className="analytics-grid">
              <div className="chart-card">
                <div className="chart-title"><i className="fas fa-shield-virus" style={{ color: '#10b981' }}></i> Risk Distribution</div>
                <div style={{ height: '300px' }}><Doughnut data={chartData.riskDistribution} options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }} /></div>
              </div>
              <div className="chart-card">
                <div className="chart-title"><i className="fas fa-folder-open" style={{ color: '#0ea5e9' }}></i> Category Analysis</div>
                <div style={{ height: '300px' }}><Bar data={chartData.docTypes} options={{ maintainAspectRatio: false, plugins: { legend: { display: false } } }} /></div>
              </div>
              <div className="chart-card">
                <div className="chart-title"><i className="fas fa-check-circle" style={{ color: '#4f46e5' }}></i> Approval Pipeline</div>
                <div style={{ height: '300px' }}><Bar data={chartData.approverStats} options={{ maintainAspectRatio: false, indexAxis: 'y' }} /></div>
              </div>
              <div className="chart-card">
                <div className="chart-title"><i className="fas fa-microscope" style={{ color: '#8b5cf6' }}></i> Reviewer Calibration</div>
                <div style={{ height: '300px' }}><Pie data={chartData.reviewerStats} options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }} /></div>
              </div>
            </div>
          </div>
        )}
      </div>

      {showSummaryModal && (
        <div className="summary-modal-overlay">
          <div className="summary-modal">
            <button className="close-modal-btn" onClick={() => setShowSummaryModal(false)}>&times;</button>
            <h3><i className="fas fa-robot"></i> AI Analysis Report</h3>
            <div className="summary-text" dangerouslySetInnerHTML={{ __html: selectedSummary }}></div>
          </div>
        </div>
      )}

      {showExtModal && (
        <div className="modal-overlay" style={{ display: 'flex' }}>
          <div className="modal-content" style={{ width: '95vw', height: '95vh', maxWidth: 'none' }}>
            <div className="modal-header">
              <h3>Preview: {extDoc?.fileName || 'Document'}</h3>
              <button className="modal-close" onClick={() => setShowExtModal(false)}>&times;</button>
            </div>
            <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', minHeight: '0' }}>
              <iframe src={extDoc?.fileUrl} style={{ width: '100%', flex: 1, minHeight: '60vh', border: 'none', borderRadius: '8px' }} title="preview-frame"></iframe>
              <div style={{ marginTop: '20px', display: 'flex', gap: '20px', alignItems: 'center', borderTop: '1px solid #eee', paddingTop: '15px' }}>
                <p style={{ margin: 0 }}>Current Expiry: <strong>{formatDate(extDoc?.expiryDate)}</strong></p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <label>New Requested Date:</label>
                  <input type="date" className="form-control" value={newExtDate} onChange={(e) => setNewExtDate(e.target.value)} min={new Date().toISOString().split("T")[0]} style={{ width: 'auto' }} />
                </div>
                <button className="btn btn-primary" style={{ padding: '8px 20px' }} onClick={submitExtension}>Send Request</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showUpdateModal && updateDoc && (
        <div className="modal-overlay" style={{ display: 'flex' }}>
          <div className="modal-content" style={{ width: '95vw', height: '95vh', maxWidth: 'none' }}>
            <div className="modal-header">
              <h3>Update Document: {updateDoc.fileName}</h3>
              <button className="modal-close" onClick={() => setShowUpdateModal(false)}>&times;</button>
            </div>
            <div style={{ flex: 1, padding: '20px', display: 'flex', gap: '20px' }}>
              <div style={{ flex: 2, background: '#f8fafc', borderRadius: '12px', overflow: 'hidden' }}>
                <iframe src={updateDoc.fileUrl} style={{ width: '100%', height: '100%', border: 'none' }} title="current-doc-preview"></iframe>
              </div>
              <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <p className="text-muted">Uploading a new file will create <strong>{updateDoc.versionLabel ? 'Next Version' : 'V2'}</strong> and re-run AI analysis.</p>

                <div className="form-group" style={{ marginBottom: '15px' }}>
                  <label style={{ fontWeight: 600 }}>New File (PDF):</label>
                  <input type="file" onChange={(e) => setUpdateFile(e.target.files[0])} accept=".pdf" className="form-control" />
                </div>

                <div className="form-group" style={{ marginBottom: '15px' }}>
                  <label style={{ fontWeight: 600 }}>New Start Date:</label>
                  <input type="date" value={updateStart} onChange={(e) => setUpdateStart(e.target.value)} className="form-control" />
                </div>

                <div className="form-group" style={{ marginBottom: '15px' }}>
                  <label style={{ fontWeight: 600 }}>New Expiry Date:</label>
                  <input type="date" value={updateExpiry} onChange={(e) => setUpdateExpiry(e.target.value)} className="form-control" />
                </div>

                <button className="btn btn-primary" style={{ marginTop: '20px', width: '100%', padding: '12px' }} onClick={handleUpdateSubmit} disabled={loading}>
                  {loading ? "Processing..." : "Submit Update"}
                </button>

                {/* ✅ Added: AI Summary for context */}
                {updateDoc.aiSummary && (
                  <div style={{ marginTop: '20px', borderTop: '1px solid #eee', paddingTop: '15px' }}>
                    <h5 style={{ fontSize: '0.9rem', fontWeight: 800, color: '#1e293b' }}><i className="fas fa-robot"></i> Analysis Background:</h5>
                    <div dangerouslySetInnerHTML={{ __html: updateDoc.aiSummary }} style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: '1.4', maxHeight: '150px', overflowY: 'auto' }} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ✅ Added: Preview Modal (Same as Approver) */}
      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)} style={{ display: 'flex', zIndex: 3000 }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '60vw', maxWidth: '1200px', height: '90vh', padding: '0', borderRadius: '16px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 20px', background: 'white', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#1e293b' }}>Preview: {previewDoc.fileName}</h3>
              <button onClick={() => setPreviewDoc(null)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: '#64748b' }}>&times;</button>
            </div>
            <div style={{ flex: 1, position: 'relative', width: '100%', height: '100%' }}>
              <iframe
                src={previewDoc.fileUrl}
                title="Document Preview"
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default UserDashboard;
