
import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Header from './Header';
import { Invoice, Payment, InvoiceStatus, Client, CompanySettings, DeliveryNote } from '../types';
import { Search, CreditCard, AlertCircle, CheckCircle, PieChart, DollarSign, Users, X, MoreVertical, ChevronDown, FileText, Truck, Folder, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { extractDocumentYear } from '../utils/yearHelper';

interface PaymentTrackingProps {
    companySettings?: CompanySettings | null;
    invoices: Invoice[];
    deliveryNotes?: DeliveryNote[];
    payments: Payment[];
    onAddPayment: (payment: Omit<Payment, 'id'> | Omit<Payment, 'id'>[]) => void | Promise<void>;
    clients: Client[];
}

interface PaymentDocumentItem {
    id: string;
    type: 'invoice' | 'deliveryNote';
    documentId: string;
    clientId: string;
    clientName: string;
    amount: number;
    amountPaid: number;
    remaining: number;
    status: InvoiceStatus | string;
    isPaid: boolean;
    isPartial: boolean;
    isOutstanding: boolean;
    year: number;
}

const PaymentTracking: React.FC<PaymentTrackingProps> = ({ invoices, deliveryNotes = [], payments, onAddPayment, clients, companySettings }) => {
    const { t, isRTL, language } = useLanguage();
    const [activeTab, setActiveTab] = useState<'outstanding' | 'partial' | 'paid'>('outstanding');
    const [docTypeFilter, setDocTypeFilter] = useState<'all' | 'invoice' | 'deliveryNote'>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [selectedItem, setSelectedItem] = useState<PaymentDocumentItem | null>(null);
    const groupByYear = Boolean(companySettings?.groupDocumentsByYear);
    const [selectedYear, setSelectedYear] = useState<number | 'all'>(new Date().getFullYear());
    
    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // Reset page when tab, search or client filter changes
    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, docTypeFilter, searchTerm, selectedClientId, selectedYear]);

    // Payment Modal State (supports multiple checks / effets / mixed splits)
    const [paymentLines, setPaymentLines] = useState<Array<{
        id: string;
        amount: number;
        method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire';
        reference: string;
        bankName: string;
        date: string;
    }>>([]);

    // Action Menu State
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [menuPosition, setMenuPosition] = useState<{top: number, left: number, transformOrigin: string} | null>(null);

    useEffect(() => {
        const handleClickOutside = () => setActiveMenuId(null);
        if(activeMenuId) {
            document.addEventListener('click', handleClickOutside);
            window.addEventListener('scroll', handleClickOutside, true);
        }
        return () => {
            document.removeEventListener('click', handleClickOutside);
            window.removeEventListener('scroll', handleClickOutside, true);
        };
    }, [activeMenuId]);

    const allDocuments = useMemo<PaymentDocumentItem[]>(() => {
        const items: PaymentDocumentItem[] = [];

        // 1. Invoices (exclude drafts)
        invoices.filter(inv => inv.status !== InvoiceStatus.Draft).forEach(inv => {
            const amount = inv.amount || 0;
            const amountPaid = inv.amountPaid || 0;
            const remaining = Math.max(0, amount - amountPaid);
            const isPaid = inv.status === InvoiceStatus.Paid || (amountPaid >= amount - 0.1 && amount > 0);
            const isPartial = inv.status === InvoiceStatus.Partial || (amountPaid > 0 && remaining > 0.01);
            const isOutstanding = remaining > 0.01;

            items.push({
                id: inv.id,
                type: 'invoice',
                documentId: inv.documentId || inv.id,
                clientId: inv.clientId,
                clientName: inv.clientName,
                amount,
                amountPaid,
                remaining,
                status: inv.status,
                isPaid,
                isPartial,
                isOutstanding,
                year: extractDocumentYear(inv)
            });
        });

        // 2. Standalone Delivery Notes (exclude drafts and already converted BLs)
        deliveryNotes.filter(dn => !dn.invoiceId && dn.status !== 'Brouillon' && (dn.totalAmount || 0) > 0).forEach(dn => {
            const amount = dn.totalAmount || 0;
            const amountPaid = dn.paymentAmount || 0;
            const remaining = Math.max(0, amount - amountPaid);
            const isPaid = dn.status === 'Payé' || (amountPaid >= amount - 0.1 && amount > 0);
            const isPartial = dn.status === 'Partiellement payé' || (amountPaid > 0 && remaining > 0.01);
            const isOutstanding = remaining > 0.01;

            items.push({
                id: dn.id,
                type: 'deliveryNote',
                documentId: dn.documentId || dn.id,
                clientId: dn.clientId,
                clientName: dn.clientName,
                amount,
                amountPaid,
                remaining,
                status: dn.status || 'Non payé',
                isPaid,
                isPartial,
                isOutstanding,
                year: extractDocumentYear(dn)
            });
        });

        return items;
    }, [invoices, deliveryNotes]);

    const availableYears = useMemo(() => {
        const yearSet = new Set<number>([new Date().getFullYear()]);
        allDocuments.forEach(d => yearSet.add(d.year));
        return Array.from(yearSet).sort((a, b) => b - a);
    }, [allDocuments]);

    const yearScopedDocuments = useMemo(() => {
        if (!groupByYear || selectedYear === 'all') return allDocuments;
        return allDocuments.filter(d => d.year === selectedYear);
    }, [allDocuments, groupByYear, selectedYear]);

    const stats = useMemo(() => {
        let totalPaid = 0;
        let totalRemaining = 0;
        let partialRemaining = 0;

        const targetDocs = selectedClientId 
            ? yearScopedDocuments.filter(d => d.clientId === selectedClientId)
            : yearScopedDocuments;

        targetDocs.forEach(doc => {
            totalPaid += doc.amountPaid;
            totalRemaining += doc.remaining;

            if (doc.isPartial) {
                partialRemaining += doc.remaining;
            }
        });

        return { totalPaid, totalRemaining, partialRemaining };
    }, [yearScopedDocuments, selectedClientId]);

    const filteredDocuments = useMemo(() => {
        let filtered = yearScopedDocuments;

        // Filter by Doc Type
        if (docTypeFilter !== 'all') {
            filtered = filtered.filter(d => d.type === docTypeFilter);
        }

        // Filter by Client
        if (selectedClientId) {
            filtered = filtered.filter(d => d.clientId === selectedClientId);
        }

        // Filter by Tab
        if (activeTab === 'outstanding') {
            filtered = filtered.filter(d => d.isOutstanding);
        } else if (activeTab === 'partial') {
            filtered = filtered.filter(d => d.isPartial);
        } else if (activeTab === 'paid') {
            filtered = filtered.filter(d => d.isPaid);
        }

        // Filter by Search
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(d => 
                (d.clientName || '').toLowerCase().includes(term) ||
                (d.documentId || d.id).toLowerCase().includes(term)
            );
        }

        return filtered;
    }, [yearScopedDocuments, activeTab, docTypeFilter, searchTerm, selectedClientId]);

    const totalPages = Math.ceil(filteredDocuments.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedDocuments = filteredDocuments.slice(startIndex, startIndex + itemsPerPage);

    const getPageNumbers = () => {
        const pages = [];
        const maxVisible = 5;
        
        if (totalPages <= maxVisible) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            
            if (currentPage > 3) {
                pages.push('...');
            }
            
            const start = Math.max(2, currentPage - 1);
            const end = Math.min(totalPages - 1, currentPage + 1);
            
            for (let i = start; i <= end; i++) {
                if (!pages.includes(i)) pages.push(i);
            }
            
            if (currentPage < totalPages - 2) {
                pages.push('...');
            }
            
            if (!pages.includes(totalPages)) pages.push(totalPages);
        }
        return pages;
    };

    const toggleMenu = (e: React.MouseEvent, docItem: PaymentDocumentItem) => {
        e.stopPropagation();
        if (activeMenuId === docItem.id) {
            setActiveMenuId(null);
            setMenuPosition(null);
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const menuHeight = 160; 
            const menuWidth = 192; 
            
            let top: number;
            let transformOrigin: string;
            
            if (rect.bottom + menuHeight > viewportHeight) {
                top = rect.top + window.scrollY - menuHeight - 5;
                transformOrigin = isRTL ? 'bottom left' : 'bottom right';
            } else {
                top = rect.bottom + window.scrollY + 5;
                transformOrigin = isRTL ? 'top left' : 'top right';
            }

            let left: number;
            if (isRTL) {
                left = rect.left + window.scrollX;
            } else {
                left = rect.right + window.scrollX - menuWidth;
            }

            setActiveMenuId(docItem.id);
            setMenuPosition({ top, left: Math.max(10, left), transformOrigin });
        }
    };

    const handleOpenPayment = (item: PaymentDocumentItem) => {
        setSelectedItem(item);
        setPaymentLines([{
            id: `pay-${Date.now()}`,
            amount: Number(item.remaining.toFixed(2)),
            method: 'Virement',
            reference: '',
            bankName: '',
            date: new Date().toISOString().split('T')[0]
        }]);
        setActiveMenuId(null);
    };

    const handlePaymentSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedItem) return;

        const validLines = paymentLines.filter(line => Number(line.amount) > 0);
        if (validLines.length === 0) return;

        const paymentsToCreate: Omit<Payment, 'id'>[] = validLines.map(line => ({
            invoiceId: selectedItem.id,
            invoiceNumber: selectedItem.documentId || selectedItem.id,
            clientId: selectedItem.clientId,
            clientName: selectedItem.clientName,
            date: line.date || new Date().toISOString().split('T')[0],
            amount: Number(line.amount),
            method: line.method,
            reference: (line.method === 'Chèque' || line.method === 'Effet') ? (line.reference.trim() || undefined) : undefined,
            bankName: (line.method === 'Chèque' || line.method === 'Effet') ? (line.bankName.trim() || undefined) : undefined
        }));

        onAddPayment(paymentsToCreate.length === 1 ? paymentsToCreate[0] : paymentsToCreate);
        setSelectedItem(null);
        setPaymentLines([]);
    };

    const currencyCode = companySettings?.defaultCurrencyCode || 'MAD';
    const locale = language === 'es' ? 'es-ES' : (language === 'ar' ? 'ar-MA' : 'fr-FR');

    return (
        <div dir={isRTL ? 'rtl' : 'ltr'} className="pb-20">
            <Header title={t('paymentTracking')} />

            {groupByYear && (
                <div className="mb-4 flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
                    {availableYears.map((yr) => (
                        <button
                            key={yr}
                            type="button"
                            onClick={() => setSelectedYear(yr)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                                selectedYear === yr
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            <Folder className="h-4 w-4" />
                            <span>{t('folder')} {yr}</span>
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => setSelectedYear('all')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            selectedYear === 'all'
                                ? 'bg-slate-800 text-white shadow-sm'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        <span>{t('allYears')}</span>
                    </button>
                </div>
            )}

            {/* Selection Client, Type Document et Barre de recherche */}
            <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-100 mb-6 flex flex-col md:flex-row gap-4 sm:gap-6 items-end">
                <div className="w-full md:w-1/4 space-y-1.5">
                    <label className="block text-[10px] sm:text-xs font-black text-slate-400 uppercase ml-1 flex items-center gap-1.5">
                        <Users size={12} className="text-emerald-600 sm:w-[14px] sm:h-[14px]"/> {t('client')}
                    </label>
                    <div className="relative">
                        <select 
                            value={selectedClientId} 
                            onChange={(e) => setSelectedClientId(e.target.value)}
                            className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-10 sm:h-12 transition-all appearance-none pr-10 rtl:pl-10 rtl:pr-3"
                        >
                            <option value="">{language === 'es' ? 'Todos los clientes' : 'Tous les clients'}</option>
                            {clients.map(c => (
                                <option key={c.id} value={c.id}>{c.company || c.name}</option>
                            ))}
                        </select>
                        <div className={`pointer-events-none absolute inset-y-0 flex items-center px-3 ${isRTL ? 'left-0' : 'right-0'}`}>
                            <ChevronDown size={14} className="text-slate-400 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                </div>

                <div className="w-full md:w-1/4 space-y-1.5">
                    <label className="block text-[10px] sm:text-xs font-black text-slate-400 uppercase ml-1 flex items-center gap-1.5">
                        <FileText size={12} className="text-emerald-600 sm:w-[14px] sm:h-[14px]"/> {language === 'ar' ? 'نوع الوثيقة' : 'Type de document'}
                    </label>
                    <div className="relative">
                        <select 
                            value={docTypeFilter} 
                            onChange={(e) => setDocTypeFilter(e.target.value as any)}
                            className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-10 sm:h-12 transition-all appearance-none pr-10 rtl:pl-10 rtl:pr-3"
                        >
                            <option value="all">{language === 'ar' ? 'الكل (فواتير وبونات التسليم)' : 'Tous (Factures & BL)'}</option>
                            <option value="invoice">{language === 'ar' ? 'فواتير فقط' : 'Factures uniquement'}</option>
                            <option value="deliveryNote">{language === 'ar' ? 'بونات التسليم فقط' : 'Bons de livraison (BL)'}</option>
                        </select>
                        <div className={`pointer-events-none absolute inset-y-0 flex items-center px-3 ${isRTL ? 'left-0' : 'right-0'}`}>
                            <ChevronDown size={14} className="text-slate-400 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                </div>

                <div className="w-full md:w-2/4 space-y-1.5">
                    <label className="block text-[10px] sm:text-xs font-black text-slate-400 uppercase ml-1 flex items-center gap-1.5">
                        <Search size={12} className="text-emerald-600 sm:w-[14px] sm:h-[14px]"/> {t('search')}
                    </label>
                    <div className="relative">
                        <div className={`pointer-events-none absolute inset-y-0 flex items-center ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'}`}>
                            <Search className="h-4 w-4 sm:h-5 sm:w-5 text-slate-300" aria-hidden="true" />
                        </div>
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder={t('searchPaymentPlaceholder')}
                            className={`block w-full rounded-xl border-slate-200 bg-slate-50 py-2 sm:py-3 text-slate-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm ${isRTL ? 'pr-9 sm:pr-10' : 'pl-9 sm:pl-10'}`}
                        />
                    </div>
                </div>
            </div>

            {/* KPI Cards Dynamiques par Client */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 mb-6">
                <div className="bg-white p-3 sm:p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col sm:flex-row items-center sm:justify-between group hover:shadow-md transition-all text-center sm:text-left">
                    <div className={isRTL ? 'sm:text-right' : 'sm:text-left'}>
                        <p className="text-[9px] sm:text-sm font-bold text-slate-400 uppercase tracking-tight sm:tracking-wider">{t('totalCollected')}</p>
                        <p className="text-base sm:text-2xl font-black text-emerald-600 mt-0.5">{stats.totalPaid.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className={`p-2 sm:p-3 bg-emerald-50 rounded-xl text-emerald-600 hidden sm:flex ${isRTL ? 'mr-4' : 'ml-4'}`}>
                        <CheckCircle size={20} className="sm:w-7 sm:h-7" />
                    </div>
                </div>

                <div className="bg-white p-3 sm:p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col sm:flex-row items-center sm:justify-between group hover:shadow-md transition-all text-center sm:text-left">
                    <div className={isRTL ? 'sm:text-right' : 'sm:text-left'}>
                        <p className="text-[9px] sm:text-sm font-bold text-slate-400 uppercase tracking-tight sm:tracking-wider">{t('outstandingToRecover')}</p>
                        <p className="text-base sm:text-2xl font-black text-red-600 mt-0.5">
                            {stats.totalRemaining.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}
                        </p>
                    </div>
                    <div className={`p-2 sm:p-3 bg-red-50 rounded-xl text-red-600 hidden sm:flex ${isRTL ? 'mr-4' : 'ml-4'}`}>
                        <AlertCircle size={20} className="sm:w-7 sm:h-7" />
                    </div>
                </div>

                <div className="bg-white p-3 sm:p-6 rounded-2xl shadow-sm border border-slate-100 col-span-2 lg:col-span-1 flex flex-col sm:flex-row items-center sm:justify-between group hover:shadow-md transition-all text-center sm:text-left">
                    <div className={isRTL ? 'sm:text-right' : 'sm:text-left'}>
                        <p className="text-[9px] sm:text-sm font-bold text-slate-400 uppercase tracking-tight sm:tracking-wider">{t('remainingOnPartial')}</p>
                        <p className="text-base sm:text-2xl font-black text-blue-600 mt-0.5">{stats.partialRemaining.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className={`p-2 sm:p-3 bg-blue-50 rounded-xl text-blue-600 hidden sm:flex ${isRTL ? 'mr-4' : 'ml-4'}`}>
                        <PieChart size={20} className="sm:w-7 sm:h-7" />
                    </div>
                </div>
            </div>

            {/* Onglets de filtrage par statut */}
            <div className="overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-hide">
                <div className={`flex rounded-xl bg-slate-200/50 p-1.5 min-w-max ${isRTL ? 'space-x-reverse' : 'space-x-1'}`}>
                    <button
                        onClick={() => setActiveTab('outstanding')}
                        className={`flex items-center gap-2 rounded-lg px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-bold leading-5 focus:outline-none transition-all ${
                            activeTab === 'outstanding'
                                ? 'bg-white text-emerald-700 shadow-sm border border-emerald-100'
                                : 'text-slate-500 hover:text-emerald-600'
                        }`}
                    >
                        <AlertCircle size={14} className="sm:w-4 sm:h-4" />
                        {t('outstandingBalances')}
                    </button>
                    <button
                        onClick={() => setActiveTab('partial')}
                        className={`flex items-center gap-2 rounded-lg px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-bold leading-5 focus:outline-none transition-all ${
                            activeTab === 'partial'
                                ? 'bg-white text-blue-700 shadow-sm border border-blue-100'
                                : 'text-slate-500 hover:text-blue-600'
                        }`}
                    >
                        <PieChart size={14} className="sm:w-4 sm:h-4" />
                        {t('partialPayments')}
                    </button>
                    <button
                        onClick={() => setActiveTab('paid')}
                        className={`flex items-center gap-2 rounded-lg px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-bold leading-5 focus:outline-none transition-all ${
                            activeTab === 'paid'
                                ? 'bg-white text-green-700 shadow-sm border border-green-100'
                                : 'text-slate-500 hover:text-green-600'
                        }`}
                    >
                        <CheckCircle size={14} className="sm:w-4 sm:h-4" />
                        {t('paidInvoices')}
                    </button>
                </div>
            </div>

            {/* Tableau des factures & BL filtrés */}
            <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200 overflow-hidden">
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100">
                        <thead className="bg-slate-50/80">
                            <tr>
                                <th scope="col" className={`px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-400 ${isRTL ? 'text-right' : 'text-left'}`}>Document</th>
                                <th scope="col" className={`px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-400 ${isRTL ? 'text-right' : 'text-left'}`}>{t('client')}</th>
                                <th scope="col" className={`px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-400 ${isRTL ? 'text-left' : 'text-right'}`}>{t('total')}</th>
                                <th scope="col" className={`px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-400 ${isRTL ? 'text-left' : 'text-right'}`}>{t('alreadyPaid')}</th>
                                <th scope="col" className={`px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-400 ${isRTL ? 'text-left' : 'text-right'}`}>{t('remaining')}</th>
                                <th scope="col" className="px-6 py-4 text-center text-xs font-black uppercase tracking-widest text-slate-400">{t('status')}</th>
                                <th scope="col" className="relative px-6 py-4 text-right"><span className="sr-only">{t('actions')}</span></th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-50">
                            {paginatedDocuments.length > 0 ? (
                                paginatedDocuments.map(item => {
                                    return (
                                        <tr key={`${item.type}-${item.id}`} className="hover:bg-emerald-50/30 transition-colors group">
                                            <td className={`px-6 py-4 whitespace-nowrap text-sm font-bold text-emerald-600 ${isRTL ? 'text-right' : 'text-left'}`}>
                                                <div className="flex items-center gap-2">
                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                                                        item.type === 'deliveryNote' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                                                    }`}>
                                                        {item.type === 'deliveryNote' ? <Truck size={10} /> : <FileText size={10} />}
                                                        {item.type === 'deliveryNote' ? 'BL' : 'FACT'}
                                                    </span>
                                                    <span>{item.documentId || item.id}</span>
                                                </div>
                                            </td>
                                            <td className={`px-6 py-4 whitespace-nowrap text-sm text-slate-900 font-semibold ${isRTL ? 'text-right' : 'text-left'}`}>
                                                {item.clientName}
                                            </td>
                                            <td className={`px-6 py-4 whitespace-nowrap text-sm text-slate-600 ${isRTL ? 'text-left' : 'text-right'}`}>
                                                {item.amount.toLocaleString(locale, { style: 'currency', currency: currencyCode })}
                                            </td>
                                            <td className={`px-6 py-4 whitespace-nowrap text-sm text-emerald-600 font-bold ${isRTL ? 'text-left' : 'text-right'}`}>
                                                {item.amountPaid > 0 ? item.amountPaid.toLocaleString(locale, { style: 'currency', currency: currencyCode }) : '-'}
                                            </td>
                                            <td className={`px-6 py-4 whitespace-nowrap text-sm font-black ${isRTL ? 'text-left' : 'text-right'}`}>
                                                <span className={item.remaining > 0.01 ? 'text-red-600 bg-red-50 px-2 py-1 rounded-lg' : 'text-slate-400'}>
                                                    {item.remaining > 0.01 ? item.remaining.toLocaleString(locale, { style: 'currency', currency: currencyCode }) : '0.00'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                                                    item.isPaid ? 'bg-green-100 text-green-700' :
                                                    item.isPartial ? 'bg-blue-100 text-blue-700' :
                                                    item.status === InvoiceStatus.Overdue ? 'bg-red-100 text-red-700' :
                                                    'bg-amber-100 text-amber-700'
                                                }`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium relative">
                                                <button 
                                                    onClick={(e) => toggleMenu(e, item)}
                                                    className={`p-2 rounded-full transition-colors ${activeMenuId === item.id ? 'bg-slate-200 text-slate-900' : 'text-slate-300 hover:bg-slate-100 group-hover:text-slate-500'}`}
                                                >
                                                    <MoreVertical size={18} />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={7} className="px-6 py-24 text-center">
                                        <div className="flex flex-col items-center justify-center">
                                            <Search className="h-16 w-16 text-slate-100 mb-4" strokeWidth={1} />
                                            <p className="text-xl font-bold text-slate-800">{t('noFinancialData')}</p>
                                            <p className="text-sm text-slate-400 mt-1">Aucun document ne correspond à vos critères de filtrage.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-slate-100 bg-slate-50/10 p-2">
                    {paginatedDocuments.length > 0 ? (
                        paginatedDocuments.map(item => {
                            return (
                                <div key={`${item.type}-${item.id}`} className="p-4 bg-white mb-2 rounded-2xl shadow-sm border border-slate-100 transition-all active:scale-[0.99] group">
                                    <div className={`flex justify-between items-start mb-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                        <div className="min-w-0 flex-1">
                                            <div className={`flex items-center gap-2 mb-0.5 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                                                    item.type === 'deliveryNote' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                                                }`}>
                                                    {item.type === 'deliveryNote' ? <Truck size={10} /> : <FileText size={10} />}
                                                    {item.type === 'deliveryNote' ? 'BL' : 'FACT'}
                                                </span>
                                                <p className="text-[10px] font-black text-emerald-600 tracking-tight">{item.documentId || item.id}</p>
                                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest ${
                                                    item.isPaid ? 'bg-green-100 text-green-700' :
                                                    item.isPartial ? 'bg-blue-100 text-blue-700' :
                                                    item.status === InvoiceStatus.Overdue ? 'bg-red-100 text-red-700' :
                                                    'bg-amber-100 text-amber-700'
                                                }`}>
                                                    {item.status}
                                                </span>
                                            </div>
                                            <p className={`text-sm font-bold text-slate-900 truncate pr-2 ${isRTL ? 'text-right' : 'text-left'}`}>{item.clientName}</p>
                                        </div>
                                        <button 
                                            onClick={(e) => toggleMenu(e, item)}
                                            className={`p-2 rounded-xl transition-all border border-slate-50 active:bg-slate-100 ${activeMenuId === item.id ? 'bg-slate-900 text-white shadow-lg' : 'bg-white text-slate-300'}`}
                                        >
                                            <MoreVertical size={18} />
                                        </button>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100/50">
                                        <div className={isRTL ? 'text-right' : 'text-left'}>
                                            <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{t('total')}</p>
                                            <p className="text-[13px] font-black text-slate-800">
                                                {item.amount.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}
                                            </p>
                                        </div>
                                        <div className={isRTL ? 'text-left' : 'text-right'}>
                                            <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{t('paid')}</p>
                                            <p className="text-[13px] font-black text-emerald-600">
                                                {item.amountPaid.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}
                                            </p>
                                        </div>
                                        <div className={`col-span-2 pt-2 mt-1 border-t border-slate-200/50 flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                                            <p className="text-[9px] font-black text-red-500 uppercase tracking-widest leading-none">{t('remaining')}</p>
                                            <p className={`text-sm font-black leading-none ${item.remaining > 0.01 ? 'text-red-600' : 'text-slate-300'}`}>
                                                {item.remaining.toLocaleString(locale, { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 })}
                                            </p>
                                        </div>
                                    </div>

                                    {item.remaining > 0.01 && (
                                        <button 
                                            onClick={() => handleOpenPayment(item)}
                                            className="w-full mt-3 flex items-center justify-center gap-2 py-3 bg-emerald-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-emerald-100 active:scale-95 transition-all"
                                        >
                                            <CreditCard size={14} />
                                            <span>{t('collectPayment')}</span>
                                        </button>
                                    )}
                                </div>
                            );
                        })
                    ) : (
                        <div className="text-center py-10 px-4">
                            <Search className="h-10 w-10 text-slate-200 mx-auto mb-2" strokeWidth={1.5} />
                            <p className="text-sm font-bold text-slate-800">{t('noFinancialData')}</p>
                        </div>
                    )}
                </div>

                {/* Pagination UI */}
                {totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-5 bg-white border-t border-slate-100">
                        <div className="flex-1 flex justify-between sm:hidden gap-3">
                            <button
                                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                disabled={currentPage === 1}
                                className="flex-1 inline-flex items-center justify-center px-4 py-3 text-[10px] font-black rounded-xl text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 transition-all uppercase tracking-widest shadow-sm"
                            >
                                {isRTL ? 'التالي' : 'PRÉCÉDENT'}
                            </button>
                            <button
                                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                disabled={currentPage === totalPages}
                                className="flex-1 inline-flex items-center justify-center px-4 py-3 text-[10px] font-black rounded-xl text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 transition-all uppercase tracking-widest shadow-sm"
                            >
                                {isRTL ? 'السابق' : 'SUIVANT'}
                            </button>
                        </div>
                        <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-medium text-slate-500">
                                    Affichage de <span className="font-bold text-emerald-600">{startIndex + 1}</span> à <span className="font-bold text-emerald-600">{Math.min(startIndex + itemsPerPage, filteredDocuments.length)}</span> sur <span className="font-bold text-emerald-600">{filteredDocuments.length}</span> documents
                                </p>
                            </div>
                            <div>
                                <nav className="relative z-0 inline-flex rounded-xl shadow-sm -space-x-px gap-1" aria-label="Pagination">
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                        disabled={currentPage === 1}
                                        className="relative inline-flex items-center px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-400 hover:bg-slate-50 disabled:opacity-30 transition-all"
                                    >
                                        <ChevronDown size={18} className={isRTL ? '-rotate-90' : 'rotate-90'} />
                                    </button>
                                    {getPageNumbers().map((page, i) => (
                                        <React.Fragment key={i}>
                                            {page === '...' ? (
                                                <span className="relative inline-flex items-center px-4 py-2 text-xs font-bold text-slate-300">
                                                    ...
                                                </span>
                                            ) : (
                                                <button
                                                    onClick={() => setCurrentPage(page as number)}
                                                    className={`relative inline-flex items-center px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                                        currentPage === page 
                                                            ? 'z-10 bg-emerald-600 text-white shadow-lg shadow-emerald-200 active:scale-95' 
                                                            : 'bg-white text-slate-500 hover:bg-slate-50 hover:text-emerald-600 border border-transparent'
                                                    }`}
                                                >
                                                    {page}
                                                </button>
                                            )}
                                        </React.Fragment>
                                    ))}
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                        disabled={currentPage === totalPages}
                                        className="relative inline-flex items-center px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-400 hover:bg-slate-50 disabled:opacity-30 transition-all"
                                    >
                                        <ChevronDown size={18} className={isRTL ? 'rotate-90' : '-rotate-90'} />
                                    </button>
                                </nav>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Menu Dropdown via Portal avec positionnement intelligent */}
            {activeMenuId && filteredDocuments.find(d => d.id === activeMenuId) && menuPosition && createPortal(
                <div 
                    className="absolute z-[9999] w-48 origin-top-right rounded-xl bg-white shadow-2xl ring-1 ring-black ring-opacity-10 focus:outline-none animate-in fade-in zoom-in-95 duration-100"
                    style={{ 
                        top: menuPosition.top, 
                        left: menuPosition.left,
                        transformOrigin: menuPosition.transformOrigin
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="py-1.5">
                        {(() => {
                            const docItem = filteredDocuments.find(i => i.id === activeMenuId);
                            const remaining = docItem ? docItem.remaining : 0;
                            
                            return (
                                <>
                                    {remaining > 0.01 ? (
                                        <button 
                                            onClick={() => handleOpenPayment(docItem!)}
                                            className="flex w-full items-center px-4 py-3 text-sm font-bold text-emerald-700 hover:bg-emerald-50 transition-colors"
                                        >
                                            <CreditCard size={16} className={`${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('collectPayment')}
                                        </button>
                                    ) : (
                                        <div className="px-4 py-3 text-sm text-slate-400 flex items-center font-medium italic">
                                            <CheckCircle size={16} className={`${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('pdfSettled')}
                                        </div>
                                    )}
                                </>
                            );
                        })()}
                    </div>
                </div>,
                document.body
            )}

            {/* Modal de règlement (multi chèques / effets / règlements) */}
            {selectedItem && (() => {
                const totalEntered = paymentLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
                const remainingAfter = Math.max(0, selectedItem.remaining - totalEntered);
                const isOverpaying = totalEntered > selectedItem.remaining + 0.05;
                const priorPayments = payments.filter(p => p.invoiceId === selectedItem.id || p.invoiceNumber === selectedItem.documentId);

                const updatePaymentLine = (idx: number, patch: Partial<typeof paymentLines[number]>) => {
                    setPaymentLines(prev => prev.map((line, i) => i === idx ? { ...line, ...patch } : line));
                };

                const addPaymentLine = () => {
                    const last = paymentLines[paymentLines.length - 1];
                    const suggestedRemaining = Math.max(0, Number((selectedItem.remaining - totalEntered).toFixed(2)));
                    setPaymentLines(prev => [
                        ...prev,
                        {
                            id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            amount: suggestedRemaining,
                            method: last?.method || 'Chèque',
                            reference: '',
                            bankName: last?.bankName || '',
                            date: new Date().toISOString().split('T')[0]
                        }
                    ]);
                };

                return (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                        <div className="bg-white rounded-3xl shadow-2xl p-6 sm:p-7 w-full max-w-xl max-h-[92vh] flex flex-col animate-in fade-in zoom-in duration-200">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                                    <CreditCard className="text-emerald-600 sm:w-6 sm:h-6" size={20} /> {t('recordPayment')}
                                </h3>
                                <button onClick={() => setSelectedItem(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-all"><X size={20} /></button>
                            </div>

                            <div className="bg-slate-50 p-4 rounded-2xl mb-4 text-xs sm:text-sm border border-slate-100 shadow-inner">
                                <div className="flex justify-between mb-1.5">
                                    <span className="text-slate-400 font-black uppercase text-[9px] sm:text-[10px] tracking-widest">
                                        {selectedItem.type === 'deliveryNote' ? 'Bon de Livraison' : t('invoices')}
                                    </span>
                                    <span className="font-bold text-slate-900">#{selectedItem.documentId || selectedItem.id}</span>
                                </div>
                                <div className="flex justify-between mb-1.5">
                                    <span className="text-slate-400 font-black uppercase text-[9px] sm:text-[10px] tracking-widest">{t('client')}</span>
                                    <span className="font-bold text-slate-900 truncate max-w-[180px] sm:max-w-[260px]">{selectedItem.clientName}</span>
                                </div>
                                <div className="h-px bg-slate-200/60 my-2.5"></div>
                                <div className="flex justify-between items-center font-black">
                                    <span className="text-red-500 uppercase text-[9px] sm:text-[10px] tracking-widest">{t('remaining')}</span>
                                    <span className="text-lg sm:text-xl text-red-600">{selectedItem.remaining.toLocaleString(locale, { style: 'currency', currency: currencyCode })}</span>
                                </div>
                            </div>

                            {priorPayments.length > 0 && (
                                <div className="mb-4 p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 mb-1.5">
                                        Règlements déjà enregistrés ({priorPayments.length})
                                    </p>
                                    <div className="space-y-1 max-h-24 overflow-y-auto">
                                        {priorPayments.map(p => (
                                            <div key={p.id} className="flex justify-between items-center text-xs text-emerald-900">
                                                <span className="truncate pr-2">
                                                    {p.method}{p.reference ? ` N° ${p.reference}` : ''}{p.bankName ? ` (${p.bankName})` : ''} • {new Date(p.date).toLocaleDateString(locale)}
                                                </span>
                                                <span className="font-bold whitespace-nowrap">{p.amount.toLocaleString(locale, { style: 'currency', currency: currencyCode })}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <form onSubmit={handlePaymentSubmit} className="flex flex-col flex-1 min-h-0">
                                <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                                    {paymentLines.map((line, idx) => (
                                        <div key={line.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-lg">
                                                    Règlement #{idx + 1}
                                                </span>
                                                {paymentLines.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPaymentLines(prev => prev.filter((_, i) => i !== idx))}
                                                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                        title="Supprimer"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                <div className="space-y-1">
                                                    <label className="block text-[11px] font-black text-slate-700 ml-1">{t('amount')} ({currencyCode})</label>
                                                    <input 
                                                        type="number" 
                                                        step="0.01"
                                                        min="0"
                                                        value={line.amount}
                                                        onChange={e => updatePaymentLine(idx, { amount: parseFloat(e.target.value) || 0 })}
                                                        className="block w-full rounded-xl border-slate-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 font-black text-sm h-11 px-3"
                                                    />
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="block text-[11px] font-black text-slate-700 ml-1">{t('paymentMode')}</label>
                                                    <select 
                                                        value={line.method}
                                                        onChange={e => updatePaymentLine(idx, { method: e.target.value as any })}
                                                        className="block w-full rounded-xl border-slate-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 h-11 font-bold text-slate-700 text-xs sm:text-sm px-3"
                                                    >
                                                        <option value="Virement">{language === 'es' ? 'Transferencia' : (language === 'ar' ? 'تحويل' : 'Virement')}</option>
                                                        <option value="Chèque">{language === 'es' ? 'Cheque' : (language === 'ar' ? 'شيك' : 'Chèque')}</option>
                                                        <option value="Effet">{language === 'es' ? 'Pagaré / Efecto' : (language === 'ar' ? 'كمبيالة' : 'Effet')}</option>
                                                        <option value="Espèces">{language === 'es' ? 'Efectivo' : (language === 'ar' ? 'نقدا' : 'Espèces')}</option>
                                                        <option value="Carte Bancaire">{language === 'es' ? 'Tarjeta' : (language === 'ar' ? 'بطاقة' : 'Carte Bancaire')}</option>
                                                    </select>
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="block text-[11px] font-black text-slate-700 ml-1">Date / Échéance</label>
                                                    <input
                                                        type="date"
                                                        value={line.date}
                                                        onChange={e => updatePaymentLine(idx, { date: e.target.value })}
                                                        className="block w-full rounded-xl border-slate-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 h-11 text-xs sm:text-sm font-bold px-3"
                                                    />
                                                </div>
                                            </div>

                                            {(line.method === 'Chèque' || line.method === 'Effet') && (
                                                <div className="grid grid-cols-2 gap-2.5 animate-in fade-in slide-in-from-top-1">
                                                    <div className="space-y-1">
                                                        <label className="block text-[11px] font-black text-emerald-700 ml-1">
                                                            {line.method === 'Effet'
                                                                ? (language === 'es' ? 'Nº de pagaré' : (language === 'ar' ? 'رقم الكمبيالة' : "N° d'effet"))
                                                                : (language === 'es' ? 'Nº de cheque' : (language === 'ar' ? 'رقم الشيك' : 'N° de chèque'))}
                                                        </label>
                                                        <input 
                                                            type="text"
                                                            value={line.reference}
                                                            onChange={(e) => updatePaymentLine(idx, { reference: e.target.value })}
                                                            className="block w-full rounded-xl border-emerald-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 h-10 px-3 text-xs sm:text-sm font-bold"
                                                            placeholder="Ex: CH-12345"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="block text-[11px] font-black text-emerald-700 ml-1">
                                                            {language === 'es' ? 'Banco' : (language === 'ar' ? 'البنك' : 'Banque')}
                                                        </label>
                                                        <input 
                                                            type="text"
                                                            value={line.bankName}
                                                            onChange={(e) => updatePaymentLine(idx, { bankName: e.target.value })}
                                                            className="block w-full rounded-xl border-emerald-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 h-10 px-3 text-xs sm:text-sm font-bold"
                                                            placeholder="Ex: BMCE, Attijari..."
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={addPaymentLine}
                                        className="w-full py-2.5 px-4 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                                    >
                                        <Plus size={16} />
                                        Ajouter un autre chèque / effet / règlement
                                    </button>
                                </div>

                                <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                                    <div className="flex justify-between text-xs font-bold">
                                        <span className="text-slate-500">Total saisi ({paymentLines.length})</span>
                                        <span className={isOverpaying ? 'text-red-600' : 'text-emerald-700'}>
                                            {totalEntered.toLocaleString(locale, { style: 'currency', currency: currencyCode })}
                                        </span>
                                    </div>
                                    <div className="flex justify-between text-xs font-bold">
                                        <span className="text-slate-500">Reste après règlement</span>
                                        <span className={remainingAfter > 0.01 ? 'text-orange-600' : 'text-emerald-600'}>
                                            {remainingAfter.toLocaleString(locale, { style: 'currency', currency: currencyCode })}
                                        </span>
                                    </div>
                                    {isOverpaying && (
                                        <p className="text-xs text-red-600 font-semibold">Le total saisi dépasse le montant restant dû.</p>
                                    )}
                                </div>

                                <div className="flex flex-col sm:flex-row gap-3 mt-5">
                                    <button type="button" onClick={() => setSelectedItem(null)} className="flex-1 py-3 text-xs sm:text-sm font-bold text-slate-500 bg-slate-50 border border-slate-200 rounded-2xl hover:bg-slate-100 transition-all uppercase tracking-widest order-2 sm:order-1">{t('cancel')}</button>
                                    <button type="submit" disabled={totalEntered <= 0 || isOverpaying} className="flex-[2] py-3 text-xs sm:text-sm font-black text-white bg-emerald-600 rounded-2xl hover:bg-emerald-700 shadow-xl shadow-emerald-500/30 transition-all transform active:scale-95 uppercase tracking-widest order-1 sm:order-2 disabled:opacity-50">{t('confirm')}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
};

export default PaymentTracking;

