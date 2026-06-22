import React, { useEffect } from 'react';

function SigningSuccess() {
    useEffect(() => {
        // Notify parent window to refresh
        if (window.opener) {
            window.opener.postMessage('signing_complete', window.location.origin);
        }

        // Auto-close after a short delay
        const timer = setTimeout(() => {
            window.close();
        }, 2000);

        return () => clearTimeout(timer);
    }, []);

    return (
        <div style={{
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            fontFamily: 'Inter, sans-serif',
            background: '#f8fafc',
            textAlign: 'center',
            padding: '20px'
        }}>
            <div style={{
                fontSize: '60px',
                marginBottom: '20px',
                animation: 'bounce 2s infinite'
            }}>✅</div>
            <h1 style={{ color: '#1e293b', marginBottom: '10px' }}>Signature Successful!</h1>
            <p style={{ color: '#64748b', fontSize: '18px' }}>
                The document has been signed and updated. <br />
                This window will close automatically.
            </p>

            <style>{`
                @keyframes bounce {
                    0%, 20%, 50%, 80%, 100% {transform: translateY(0);}
                    40% {transform: translateY(-20px);}
                    60% {transform: translateY(-10px);}
                }
            `}</style>
        </div>
    );
}

export default SigningSuccess;
