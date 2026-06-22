import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';
import './ChatBot.css';

const ChatBot = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);

    // Auto-scroll to bottom whenever messages or window state changes
    const messagesEndRef = useRef(null);
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };
    useEffect(scrollToBottom, [messages, isOpen]);

    // Initial Greeting based on user role and name
    const location = useLocation();
    const isPublicPage = location.pathname === '/' || location.pathname === '/login';

    useEffect(() => {
        // Reset or set greeting based on page type
        const storedRole = localStorage.getItem('role');
        const storedUsername = localStorage.getItem('username');

        // ✅ Hardening: Force 'guest' if on public pages, regardless of login state
        const role = isPublicPage ? 'guest' : (storedRole || 'guest');
        const username = isPublicPage ? 'Visitor' : (storedUsername || 'Visitor');

        const greetingText = role === 'guest'
            ? "Welcome! I'm your Smart AI Assistant. I can help you understand our CLM workflow. How can I assist you today?"
            : `Hi ${username}! I'm your Smart AI Assistant. How can I help you with your ${role} portal today?`;

        setMessages([{ sender: 'bot', text: greetingText }]);
    }, [isPublicPage]);


    const handleSend = async () => {
        if (!input.trim()) return;

        const userMsg = { sender: 'user', text: input };
        setMessages(prev => [...prev, userMsg]);
        setInput("");
        setLoading(true);

        try {
            const storedRole = localStorage.getItem('role');
            const storedUsername = localStorage.getItem('username');

            // ✅ Hardening: Force guest state if on public pages
            const effectiveRole = isPublicPage ? 'guest' : (storedRole || 'guest');
            const effectiveUser = isPublicPage ? 'Visitor' : (storedUsername || 'Visitor');
            const effectiveIsGuest = isPublicPage || !storedRole;

            const res = await axios.post('/api/chat', {
                message: input,
                role: effectiveRole,
                userName: effectiveUser,
                isGuest: effectiveIsGuest // Pass guest flag to backend
            });

            const botMsg = { sender: 'bot', text: res.data.reply };
            setMessages(prev => [...prev, botMsg]);
        } catch (err) {
            setMessages(prev => [...prev, {
                sender: 'bot',
                text: "I'm having a little trouble connecting to my processing unit. Please check your connection and try asking again!"
            }]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="chatbot-container">
            {!isOpen && (
                <button className="chat-toggle" onClick={() => setIsOpen(true)}>
                    <i className="fas fa-comment-dots"></i> AI Help
                </button>
            )}

            {isOpen && (
                <div className="chat-window">
                    <div className="chat-header">
                        <span><i className="fas fa-robot"></i> Smart Assistant</span>
                        <button onClick={() => setIsOpen(false)}>&times;</button>
                    </div>
                    <div className="chat-body">
                        {messages.map((m, i) => (
                            <div key={i} className={`chat-msg ${m.sender}`}>
                                {m.text}
                            </div>
                        ))}
                        {loading && (
                            <div className="chat-typing">
                                Assistant is thinking...
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                    <div className="chat-footer">
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                            placeholder="Ask me anything..."
                        />
                        <button onClick={handleSend}><i className="fas fa-paper-plane"></i></button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ChatBot;
