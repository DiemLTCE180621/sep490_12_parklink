import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import chatService from '../../services/chatService';
import { ChevronLeft, MessageSquareText, MapPin } from 'lucide-react';

const ChatWindow = ({ room, messages, onSendMessage, onBackToList }) => {
    const { t } = useTranslation('chat');
    const { user, token } = useAuth();
    const socket = useSocket();
    const scrollContainerRef = useRef(null);

    useEffect(() => {
        const scrollToBottom = () => {
            if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
            }
        };

        const timeoutId = setTimeout(scrollToBottom, 50);
        return () => clearTimeout(timeoutId);
    }, [messages]);

    useEffect(() => {
        if (!room || !token || !user) return;

        const hasUnreadFromOther = (room._count?.messages > 0) ||
            messages.some(m => !m.is_read && Number(m.sender_id) !== Number(user.id));

        if (hasUnreadFromOther) {
            chatService.markMessagesAsRead(room.id, token).catch(console.error);
            if (socket) {
                socket.emit('mark_read', { roomId: room.id, readerId: user.id });
            }
        }
    }, [room, token, messages, socket, user]);

    if (!room) {
        return (
            <div className="flex-1 min-w-0 flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-br from-slate-50 via-teal-50/20 to-slate-100">
                {/* Decorative Background Elements */}
                <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                    <div className="absolute -top-40 -right-40 w-96 h-96 bg-teal-400/10 rounded-full blur-3xl"></div>
                    <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-emerald-400/10 rounded-full blur-3xl"></div>
                </div>

                {/* Glassmorphic Card */}
                <div className="relative z-10 flex flex-col items-center text-center p-6 sm:p-12 rounded-3xl backdrop-blur-xl bg-white/60 border border-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] max-w-md w-full mx-4">
                    <div className="relative mb-8">
                        {/* Pulse Ring Animation */}
                        <div className="absolute inset-0 bg-teal-100 rounded-full animate-ping opacity-75"></div>
                        <div className="relative w-28 h-28 bg-gradient-to-tr from-teal-500 to-emerald-400 rounded-full flex items-center justify-center shadow-lg shadow-teal-500/30">
                            <MessageSquareText className="text-white" size={56} strokeWidth={1.5} />
                        </div>
                    </div>

                    <h3 className="text-3xl font-extrabold mb-3 text-transparent bg-clip-text bg-gradient-to-r from-teal-700 to-emerald-600 tracking-tight">
                        {t('window.brand')}
                    </h3>
                    <p className="text-slate-500 font-medium">
                        {t('window.selectPrompt')}
                    </p>
                </div>
            </div>
        );
    }

    const userRoleName = typeof user?.role === 'string' ? user.role : user?.role?.name;
    const isCustomer = userRoleName === 'CUSTOMER';
    const otherName = isCustomer ? room.provider.full_name : room.customer.full_name;

    return (
        <div className="flex-1 min-w-0 flex flex-col bg-slate-50/30 h-full overflow-hidden">
            {/* Header phòng chat (Cố định) */}
            <div className="px-3 py-3 sm:px-6 sm:py-4 bg-white border-b border-slate-200 flex items-center shadow-sm shrink-0 z-10">
                <button
                    type="button"
                    onClick={onBackToList}
                    aria-label={t('window.backToList')}
                    className="md:hidden shrink-0 mr-2 p-2 rounded-full text-slate-600 hover:bg-slate-100"
                >
                    <ChevronLeft size={22} />
                </button>
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 bg-gradient-to-tr from-teal-500 to-teal-400 text-white rounded-full flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                        {otherName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-extrabold text-slate-800 text-base sm:text-lg leading-tight truncate">{otherName}</h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-1.5 font-medium truncate">
                            <MapPin size={14} className="text-teal-500" />
                            {room.facility.name}
                        </p>
                    </div>
                </div>
            </div>

            {/* Vùng hiển thị tin nhắn (Cuộn) */}
            <div
                ref={scrollContainerRef}
                className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-6 scrollbar-thin scrollbar-thumb-slate-200"
            >
                {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3">
                        <MessageSquareText size={32} className="text-slate-300 opacity-70" />
                        <p className="bg-white px-5 py-2.5 rounded-full shadow-sm text-sm border border-slate-100 font-medium">
                            {t('window.noMessagesYet')}
                        </p>
                    </div>
                ) : (
                    messages.map((msg) => (
                        <ChatMessage
                            key={msg.id}
                            message={msg}
                            isMine={Number(msg.sender_id) === Number(user?.id)}
                        />
                    ))
                )}
            </div>

            <div className="shrink-0 bg-white z-10 border-t border-slate-200">
                <ChatInput onSendMessage={onSendMessage} />
            </div>
        </div>
    );
};

export default ChatWindow;
