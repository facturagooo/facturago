import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from './Header';
import CreatePurchaseInvoiceModal from './CreatePurchaseInvoiceModal';
import ConfirmationModal from './ConfirmationModal';
import DocumentPreviewModal from './DocumentPreviewModal';
import { YearFolderGrid, YearFolderHeaderBar } from './YearFolderView';
import {
    Plus, Search, MoreVertical, Pencil, Trash2, Printer, Download, Loader2,
    CreditCard, FileText, Calendar, AlertCircle, CheckCircle2, Clock, Wallet,
    ChevronLeft, ChevronRight, MessageSquare, ArrowUpRight, X
} from 'lucide-react';
import { PurchaseOrder, Supplier, Product, CompanySettings } from '../types';
import { generatePDF, printDocument } from '../services/pdfService';
import { useLanguage } from '../contexts/LanguageContext';
import { extractDocumentYear, groupItemsByYear } from '../utils/yearHelper';
import { getPurchaseStatusInfo, PurchasePaymentState } from '../utils/purchaseStatusHelper';

interface PaymentLineInput {
    id: string;
    amount: number;
    method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire';
    reference: string;
    bankName: string;
    date: string;
}

interface PurchaseInvoicesProps {
    purchaseInvoices: PurchaseOrder[];
    suppliers: Supplier[];
    products: Product[];
    onAddPurchaseInvoice: (invoiceData: any) => Promise<any> | void;
    onUpdatePurchaseInvoice: (invoiceData: any, id: string) => Promise<any> | void;
    onDeletePurchaseInvoice: (id: string) => Promise<void> | void;
    onRecordPurchasePayment: (order: PurchaseOrder, lines: PaymentLineInput[]) => Promise<void> | void;
    companySettings?: CompanySettings | null;
    generateDocumentId?: (targetYear?: number) => string;
}

const PurchaseInvoices: React.FC<PurchaseInvoicesProps> = ({
    purchaseInvoices,
    suppliers,
    products,
    onAddPurchaseInvoice,
    onUpdatePurchaseInvoice,
    onDeletePurchaseInvoice,
    onRecordPurchasePayment,
    companySettings,
    generateDocumentId
}) => {
    const { t, isRTL, language } = useLanguage();
    const location = useLocation();
    const navigate = useNavigate();
    const currencyCode = companySettings?.defaultCurrencyCode || 'MAD';

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [invoiceToEdit, setInvoiceToEdit] = useState<PurchaseOrder | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [invoiceIdToDelete, setInvoiceIdToDelete] = useState<string | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | PurchasePaymentState>('all');

    // Payment Modal
    const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<PurchaseOrder | null>(null);
    const [paymentLines, setPaymentLines] = useState<PaymentLineInput[]>([]);
    const [isSavingPayment, setIsSavingPayment] = useState(false);

    // Preview Modal
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [selectedDocForPreview, setSelectedDocForPreview] = useState<PurchaseOrder | null>(null);
    const [selectedRecipientForPreview, setSelectedRecipientForPreview] = useState<Supplier | undefined>(undefined);

    // Menu Dropdown
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [menuPosition, setMenuPosition] = useState<{ top: number; left: number; transformOrigin: string } | null>(null);

    // Year Folder View
    const groupByYear = Boolean(companySettings?.groupDocumentsByYear);
    const [selectedYear, setSelectedYear] = useState<number | null>(null);

    useEffect(() => {
        if (!groupByYear) setSelectedYear(null);
    }, [groupByYear]);

    useEffect(() => {
        if (location.state && (location.state as any).year) {
            setSelectedYear(Number((location.state as any).year));
            window.history.replaceState({}, document.title);
        } else if (location.state && (location.state as any).openCreate) {
            setInvoiceToEdit(null);
            setIsCreateModalOpen(true);
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    useEffect(() => {
        const handleClickOutside = () => setActiveMenuId(null);
        if (activeMenuId) {
            document.addEventListener('click', handleClickOutside);
            window.addEventListener('scroll', handleClickOutside, true);
            window.addEventListener('resize', handleClickOutside);
        }
        return () => {
            document.removeEventListener('click', handleClickOutside);
            window.removeEventListener('scroll', handleClickOutside, true);
            window.removeEventListener('resize', handleClickOutside);
        };
    }, [activeMenuId]);

    const yearGroups = useMemo(
        () => groupItemsByYear(purchaseInvoices, (inv) => inv.totalAmount || 0),
        [purchaseInvoices]
    );
    const showFolderGrid = groupByYear && selectedYear === null && searchTerm.trim() === '' && statusFilter === 'all';

    const yearScopedInvoices = useMemo(() => {
        if (groupByYear && selectedYear !== null) {
            return purchaseInvoices.filter(inv => extractDocumentYear(inv) === selectedYear);
        }
        return purchaseInvoices;
    }, [purchaseInvoices, groupByYear, selectedYear]);

    // Summary stats
    const stats = useMemo(() => {
        let totalAmount = 0;
        let totalPaid = 0;
        let totalRemaining = 0;
        let overdueCount = 0;
        let overdueAmount = 0;

        yearScopedInvoices.forEach(inv => {
            const info = getPurchaseStatusInfo(inv, language);
            totalAmount += info.total;
            totalPaid += info.paid;
            totalRemaining += info.remaining;
            if (info.state === 'overdue') {
                overdueCount += 1;
                overdueAmount += info.remaining;
            }
        });

        return { totalAmount, totalPaid, totalRemaining, overdueCount, overdueAmount };
    }, [yearScopedInvoices, language]);

    const filteredInvoices = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        return yearScopedInvoices.filter(inv => {
            const info = getPurchaseStatusInfo(inv, language);
            if (statusFilter !== 'all' && info.state !== statusFilter) return false;
            if (!term) return true;
            const ref = (inv.reference || inv.lineItems?.[0]?.reference || '').toLowerCase();
            const method = (inv.paymentMethod || inv.lineItems?.[0]?.paymentMethod || '').toLowerCase();
            return (
                (inv.documentId || inv.id).toLowerCase().includes(term) ||
                (inv.supplierName || '').toLowerCase().includes(term) ||
                ref.includes(term) ||
                method.includes(term)
            );
        });
    }, [yearScopedInvoices, searchTerm, statusFilter, language]);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedInvoices = filteredInvoices.slice(startIndex, startIndex + itemsPerPage);

    useEffect(() => {
        setCurrentPage(1);
    }, [purchaseInvoices.length, searchTerm, statusFilter, selectedYear]);

    const getPageNumbers = () => {
        const pages: (number | string)[] = [];
        const maxVisible = 5;
        if (totalPages <= maxVisible) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            if (currentPage > 3) pages.push('...');
            const start = Math.max(2, currentPage - 1);
            const end = Math.min(totalPages - 1, currentPage + 1);
            for (let i = start; i <= end; i++) {
                if (!pages.includes(i)) pages.push(i);
            }
            if (currentPage < totalPages - 2) pages.push('...');
            if (!pages.includes(totalPages)) pages.push(totalPages);
        }
        return pages;
    };

    const toggleMenu = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (activeMenuId === id) {
            setActiveMenuId(null);
            setMenuPosition(null);
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const menuHeight = 310;
            const menuWidth = 224;
            let top: number;
            let transformOrigin: string;
            if (rect.bottom + menuHeight > viewportHeight) {
                top = rect.top + window.scrollY - menuHeight - 5;
                transformOrigin = isRTL ? 'bottom left' : 'bottom right';
            } else {
                top = rect.bottom + window.scrollY + 5;
                transformOrigin = isRTL ? 'top left' : 'top right';
            }
            const left = isRTL ? rect.left + window.scrollX : rect.right + window.scrollX - menuWidth;
            setActiveMenuId(id);
            setMenuPosition({ top, left: Math.max(10, left), transformOrigin });
        }
    };

    const openPaymentModal = (invoice: PurchaseOrder) => {
        setSelectedInvoiceForPayment(invoice);
        const remaining = Math.max(0, Number(((invoice.totalAmount || 0) - (invoice.amountPaid || 0)).toFixed(2)));
        const validMethods = ['Virement', 'Chèque', 'Effet', 'Espèces', 'Carte Bancaire'];
        const rawMethod = invoice.paymentMethod || invoice.lineItems?.[0]?.paymentMethod || 'Virement';
        const defaultMethod = (validMethods.includes(rawMethod) ? rawMethod : 'Virement') as PaymentLineInput['method'];
        setPaymentLines([{
            id: `pay-${Date.now()}`,
            amount: remaining,
            method: defaultMethod,
            reference: '',
            bankName: '',
            date: new Date().toISOString().split('T')[0]
        }]);
    };

    const handlePaymentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedInvoiceForPayment) return;
        const validLines = paymentLines.filter(l => Number(l.amount) > 0);
        if (validLines.length === 0) return;

        setIsSavingPayment(true);
        try {
            await onRecordPurchasePayment(selectedInvoiceForPayment, validLines);
            setSelectedInvoiceForPayment(null);
            setPaymentLines([]);
        } finally {
            setIsSavingPayment(false);
        }
    };

    const handleSaveInvoice = async (invoiceData: any, id?: string) => {
        if (id) {
            await onUpdatePurchaseInvoice(invoiceData, id);
        } else {
            await onAddPurchaseInvoice(invoiceData);
        }
    };

    const handlePrint = (inv: PurchaseOrder) => {
        const supplier = suppliers.find(s => s.id === inv.supplierId);
        printDocument("Facture d'Achat", inv, companySettings || null, supplier);
    };

    const handleDownload = async (inv: PurchaseOrder) => {
        const supplier = suppliers.find(s => s.id === inv.supplierId);
        setDownloadingId(inv.id);
        try {
            await generatePDF("Facture d'Achat", inv, companySettings || null, supplier);
        } finally {
            setDownloadingId(null);
        }
    };

    const activeInvoice = purchaseInvoices.find(inv => inv.id === activeMenuId);
    const activeInvoiceInfo = activeInvoice ? getPurchaseStatusInfo(activeInvoice, language) : null;
    const isDownloading = activeInvoice ? downloadingId === activeInvoice.id : false;

    const totalPaymentLinesSum = paymentLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

    return (
        <div className="space-y-6">
            <Header title={t('purchaseInvoices')}>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => navigate('/suppliers', { state: { tab: 'credit' } })}
                        className="inline-flex items-center gap-x-1.5 rounded-lg bg-white px-3 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200 hover:bg-slate-50 transition-all"
                    >
                        <Wallet className="h-4 w-4 text-amber-600" />
                        <span className="hidden sm:inline">{language === 'fr' ? 'Crédit Fournisseur' : 'Supplier Credit'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { setInvoiceToEdit(null); setIsCreateModalOpen(true); }}
                        className="inline-flex items-center gap-x-1.5 rounded-lg bg-emerald-600 px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-all hover:scale-[1.02] active:scale-[0.97]"
                    >
                        <Plus className="h-4 w-4 sm:h-5 sm:w-5" />
                        <span className="hidden xs:inline">{t('newPurchaseInvoice')}</span>
                        <span className="xs:hidden">{t('add')}</span>
                    </button>
                </div>
            </Header>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <FileText size={20} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                            {language === 'fr' ? 'Total Achats' : 'Total Purchases'}
                        </p>
                        <p className="text-lg font-black text-slate-900 font-mono truncate">
                            {stats.totalAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} <span className="text-xs font-bold text-slate-400">{currencyCode}</span>
                        </p>
                    </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={20} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                            {language === 'fr' ? 'Total Payé' : 'Total Paid'}
                        </p>
                        <p className="text-lg font-black text-emerald-600 font-mono truncate">
                            {stats.totalPaid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} <span className="text-xs font-bold text-emerald-300">{currencyCode}</span>
                        </p>
                    </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Clock size={20} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                            {language === 'fr' ? 'Reste à Payer' : 'Balance Due'}
                        </p>
                        <p className="text-lg font-black text-amber-600 font-mono truncate">
                            {stats.totalRemaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} <span className="text-xs font-bold text-amber-300">{currencyCode}</span>
                        </p>
                    </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                        <AlertCircle size={20} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                            {language === 'fr' ? `En Retard (${stats.overdueCount})` : `Overdue (${stats.overdueCount})`}
                        </p>
                        <p className="text-lg font-black text-red-600 font-mono truncate">
                            {stats.overdueAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} <span className="text-xs font-bold text-red-300">{currencyCode}</span>
                        </p>
                    </div>
                </div>
            </div>

            <CreatePurchaseInvoiceModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onSave={handleSaveInvoice}
                suppliers={suppliers}
                products={products}
                invoiceToEdit={invoiceToEdit}
                companySettings={companySettings}
                generateDocumentId={generateDocumentId}
            />

            <ConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={() => {
                    if (invoiceIdToDelete) onDeletePurchaseInvoice(invoiceIdToDelete);
                    setIsDeleteModalOpen(false);
                    setInvoiceIdToDelete(null);
                }}
                title={t('confirmDelete')}
                message={t('confirmDeleteMessage')}
            />

            {selectedDocForPreview && (
                <DocumentPreviewModal
                    isOpen={isPreviewModalOpen}
                    onClose={() => setIsPreviewModalOpen(false)}
                    type="Facture d'Achat"
                    doc={selectedDocForPreview}
                    settings={companySettings || null}
                    recipient={selectedRecipientForPreview}
                />
            )}

            {showFolderGrid ? (
                <YearFolderGrid
                    groups={yearGroups}
                    onSelectYear={(yr) => setSelectedYear(yr)}
                    itemLabelPlural={t('purchaseInvoices').toLowerCase()}
                    itemLabelSingular={t('purchaseInvoices').toLowerCase()}
                    currencyCode={currencyCode}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                />
            ) : (
                <>
                    {groupByYear && selectedYear !== null && (
                        <YearFolderHeaderBar
                            selectedYear={selectedYear}
                            availableYears={yearGroups.map(g => g.year)}
                            onBack={() => { setSelectedYear(null); setSearchTerm(''); }}
                            onChangeYear={(yr) => setSelectedYear(yr)}
                            documentCount={yearScopedInvoices.length}
                            itemLabelPlural={t('purchaseInvoices').toLowerCase()}
                            itemLabelSingular={t('purchaseInvoices').toLowerCase()}
                            totalAmount={yearScopedInvoices.reduce((acc, o) => acc + (o.totalAmount || 0), 0)}
                            currencyCode={currencyCode}
                        />
                    )}

                    <div className="rounded-xl bg-white shadow-sm ring-1 ring-neutral-200 overflow-hidden">
                        {/* Search + Status Filters */}
                        <div className="p-4 border-b border-neutral-200 space-y-3">
                            <div className="relative">
                                <div className={`pointer-events-none absolute inset-y-0 flex items-center ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'}`}>
                                    <Search className="h-4 w-4 sm:h-5 sm:w-5 text-neutral-400" />
                                </div>
                                <input
                                    type="search"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder={language === 'fr' ? 'Rechercher par N°, fournisseur, réf. ou mode de paiement...' : 'Search by number, supplier, ref or payment method...'}
                                    className={`block w-full rounded-lg border-neutral-300 py-2 text-neutral-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-xs sm:text-sm ${isRTL ? 'pr-9 sm:pr-10' : 'pl-9 sm:pl-10'}`}
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {([
                                    { id: 'all', label: language === 'fr' ? 'Toutes' : 'All' },
                                    { id: 'pending', label: language === 'fr' ? 'En attente' : 'Pending' },
                                    { id: 'partial', label: language === 'fr' ? 'Partielles' : 'Partial' },
                                    { id: 'overdue', label: language === 'fr' ? 'En retard' : 'Overdue' },
                                    { id: 'paid', label: language === 'fr' ? 'Payées' : 'Paid' },
                                ] as const).map(filter => (
                                    <button
                                        key={filter.id}
                                        type="button"
                                        onClick={() => setStatusFilter(filter.id)}
                                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                            statusFilter === filter.id
                                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {filter.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="min-w-full divide-y divide-neutral-200">
                                <thead className="bg-neutral-50">
                                    <tr>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('purchaseInvoiceNumber')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('supplier')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('date')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('dueDate')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('paymentMethod')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-left' : 'text-right'}`}>{t('amount')}</th>
                                        <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('status')}</th>
                                        <th className="relative px-5 py-3 text-right"><span className="sr-only">{t('actions')}</span></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-200 bg-white">
                                    {paginatedInvoices.length > 0 ? (
                                        paginatedInvoices.map(inv => {
                                            const info = getPurchaseStatusInfo(inv, language);
                                            const method = inv.paymentMethod || inv.lineItems?.[0]?.paymentMethod;
                                            const details = inv.paymentDetails || inv.lineItems?.[0]?.paymentDetails || [];
                                            const ref = inv.reference || inv.lineItems?.[0]?.reference;
                                            return (
                                                <tr key={inv.id} className="hover:bg-emerald-50/50 transition-colors">
                                                    <td className="whitespace-nowrap px-5 py-4 text-sm">
                                                        <div className="font-bold text-emerald-700 font-mono">{inv.documentId || inv.id}</div>
                                                        {ref && (
                                                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">Réf: {ref}</div>
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-4 text-sm font-semibold text-slate-800">
                                                        {inv.supplierName}
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-4 text-sm text-neutral-600">
                                                        {inv.date ? new Date(inv.date).toLocaleDateString('fr-FR') : '-'}
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-4 text-sm">
                                                        {info.dueDate ? (
                                                            <div className={`flex items-center gap-1.5 font-medium ${info.isOverdue ? 'text-red-600 font-bold' : 'text-slate-700'}`}>
                                                                <Calendar size={13} className={info.isOverdue ? 'text-red-500' : 'text-slate-400'} />
                                                                {new Date(info.dueDate).toLocaleDateString('fr-FR')}
                                                                {info.isOverdue && (
                                                                    <span className="text-[10px] bg-red-50 text-red-600 px-1.5 py-0.5 rounded font-bold">
                                                                        +{info.overdueDays}j
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">-</span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-sm">
                                                        {method ? (
                                                            <div className="space-y-0.5">
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                                                                    <CreditCard size={11} className="text-slate-500" />
                                                                    {method}
                                                                </span>
                                                                {details.length > 0 && (
                                                                    <div className="text-[11px] text-slate-500 truncate max-w-[180px]" title={details.map(d => [d.method, d.number ? `N°${d.number}` : '', d.bankName || ''].filter(Boolean).join(' ')).join(' • ')}>
                                                                        {details.length > 1
                                                                            ? `${details.length} règlements`
                                                                            : [details[0].number ? `N°${details[0].number}` : '', details[0].bankName].filter(Boolean).join(' - ')}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 text-xs">-</span>
                                                        )}
                                                    </td>
                                                    <td className={`whitespace-nowrap px-5 py-4 text-sm ${isRTL ? 'text-left' : 'text-right'}`}>
                                                        <div className="font-bold text-slate-900 font-mono">
                                                            {info.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                        </div>
                                                        {info.remaining > 0.01 && (
                                                            <div className="text-[11px] font-bold text-red-600 font-mono">
                                                                {t('remaining')}: {info.remaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                            </div>
                                                        )}
                                                        {info.paid > 0.01 && info.remaining > 0.01 && (
                                                            <div className="text-[10px] font-medium text-emerald-600 font-mono">
                                                                Payé: {info.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-4 text-sm">
                                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${info.color}`}>
                                                            {info.label}
                                                        </span>
                                                    </td>
                                                    <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-medium relative">
                                                        <button
                                                            onClick={(e) => toggleMenu(e, inv.id)}
                                                            className={`p-1.5 rounded-full transition-colors ${activeMenuId === inv.id ? 'bg-neutral-200 text-neutral-800' : 'text-neutral-500 hover:bg-neutral-100'}`}
                                                        >
                                                            <MoreVertical size={20} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={8} className="text-center py-20 px-6">
                                                <div className="flex flex-col items-center justify-center">
                                                    <FileText className="h-12 w-12 text-slate-300 mb-3" />
                                                    <h3 className="text-base font-bold text-slate-800">
                                                        {language === 'fr' ? "Aucune facture d'achat trouvée" : 'No purchase invoices found'}
                                                    </h3>
                                                    <p className="text-sm text-slate-500 mt-1">
                                                        {language === 'fr' ? "Créez votre première facture d'achat pour suivre vos paiements et échéances fournisseurs." : 'Create your first purchase invoice to track supplier payments and due dates.'}
                                                    </p>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card View */}
                        <div className="md:hidden divide-y divide-neutral-200">
                            {paginatedInvoices.length > 0 ? (
                                paginatedInvoices.map(inv => {
                                    const info = getPurchaseStatusInfo(inv, language);
                                    const method = inv.paymentMethod || inv.lineItems?.[0]?.paymentMethod;
                                    const ref = inv.reference || inv.lineItems?.[0]?.reference;
                                    return (
                                        <div key={inv.id} className="p-4 space-y-3 hover:bg-emerald-50/40 transition-colors">
                                            <div className="flex justify-between items-start gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-xs font-black text-emerald-700 font-mono">{inv.documentId || inv.id}</span>
                                                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${info.color}`}>
                                                            {info.label}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm font-bold text-slate-900 truncate mt-1">{inv.supplierName}</p>
                                                    {ref && <p className="text-[11px] text-slate-500 font-mono">Réf: {ref}</p>}
                                                </div>
                                                <button
                                                    onClick={(e) => toggleMenu(e, inv.id)}
                                                    className={`p-2 rounded-xl border border-slate-100 ${activeMenuId === inv.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-500'}`}
                                                >
                                                    <MoreVertical size={18} />
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                                                <div>
                                                    <p className="text-[10px] font-bold uppercase text-slate-400">{t('dueDate')}</p>
                                                    <p className={`font-bold ${info.isOverdue ? 'text-red-600' : 'text-slate-700'}`}>
                                                        {info.dueDate ? new Date(info.dueDate).toLocaleDateString('fr-FR') : '-'}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[10px] font-bold uppercase text-slate-400">{t('paymentMethod')}</p>
                                                    <p className="font-bold text-slate-700 truncate">{method || '-'}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold uppercase text-slate-400">{t('amount')}</p>
                                                    <p className="text-sm font-black text-slate-900 font-mono">
                                                        {info.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[10px] font-bold uppercase text-slate-400">{t('remaining')}</p>
                                                    <p className={`text-sm font-black font-mono ${info.remaining > 0.01 ? 'text-red-600' : 'text-emerald-600'}`}>
                                                        {info.remaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div className="text-center py-12 px-4">
                                    <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                                    <h3 className="text-sm font-bold text-slate-800">
                                        {language === 'fr' ? "Aucune facture d'achat trouvée" : 'No purchase invoices found'}
                                    </h3>
                                </div>
                            )}
                        </div>

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div className="flex items-center justify-between px-6 py-4 bg-white border-t border-neutral-200">
                                <p className="text-xs sm:text-sm text-neutral-700">
                                    Affichage <span className="font-bold">{startIndex + 1}</span> à <span className="font-bold">{Math.min(startIndex + itemsPerPage, filteredInvoices.length)}</span> sur <span className="font-bold">{filteredInvoices.length}</span>
                                </p>
                                <nav className="inline-flex rounded-md shadow-sm -space-x-px">
                                    <button
                                        onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                                        disabled={currentPage === 1}
                                        className="px-2 py-2 rounded-l-md border border-neutral-300 bg-white text-neutral-500 hover:bg-neutral-50 disabled:opacity-50"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    {getPageNumbers().map((page, i) => (
                                        <React.Fragment key={i}>
                                            {page === '...' ? (
                                                <span className="px-3 py-2 border border-neutral-300 bg-white text-sm text-neutral-400">...</span>
                                            ) : (
                                                <button
                                                    onClick={() => setCurrentPage(page as number)}
                                                    className={`px-3 py-2 border text-sm font-medium ${currentPage === page ? 'bg-emerald-50 border-emerald-500 text-emerald-600 font-bold' : 'bg-white border-neutral-300 text-neutral-500 hover:bg-neutral-50'}`}
                                                >
                                                    {page}
                                                </button>
                                            )}
                                        </React.Fragment>
                                    ))}
                                    <button
                                        onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                                        disabled={currentPage === totalPages}
                                        className="px-2 py-2 rounded-r-md border border-neutral-300 bg-white text-neutral-500 hover:bg-neutral-50 disabled:opacity-50"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </nav>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Multi-line Payment Modal */}
            {selectedInvoiceForPayment && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    {language === 'fr' ? "Enregistrer un règlement fournisseur" : 'Record Supplier Payment'}
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {selectedInvoiceForPayment.documentId || selectedInvoiceForPayment.id} • {selectedInvoiceForPayment.supplierName}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedInvoiceForPayment(null)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handlePaymentSubmit} className="p-5 overflow-y-auto space-y-4">
                            <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100 text-center">
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Total TTC</p>
                                    <p className="text-sm font-black text-slate-900 font-mono">
                                        {(selectedInvoiceForPayment.totalAmount || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Déjà payé</p>
                                    <p className="text-sm font-black text-emerald-600 font-mono">
                                        {(selectedInvoiceForPayment.amountPaid || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Reste à payer</p>
                                    <p className="text-sm font-black text-red-600 font-mono">
                                        {Math.max(0, (selectedInvoiceForPayment.totalAmount || 0) - (selectedInvoiceForPayment.amountPaid || 0)).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                        {language === 'fr' ? 'Lignes de paiement (Chèque, Effet, Virement...)' : 'Payment Lines'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setPaymentLines(prev => [...prev, {
                                            id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                            amount: 0,
                                            method: 'Chèque',
                                            reference: '',
                                            bankName: '',
                                            date: new Date().toISOString().split('T')[0]
                                        }])}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100"
                                    >
                                        <Plus size={14} /> {language === 'fr' ? 'Ajouter un chèque / mode' : 'Add line'}
                                    </button>
                                </div>

                                {paymentLines.map((line, idx) => (
                                    <div key={line.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-600">Paiement #{idx + 1}</span>
                                            {paymentLines.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setPaymentLines(prev => prev.filter(l => l.id !== line.id))}
                                                    className="text-red-500 hover:bg-red-50 p-1 rounded-lg"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div>
                                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Mode de paiement</label>
                                                <select
                                                    value={line.method}
                                                    onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, method: e.target.value as PaymentLineInput['method'] } : l))}
                                                    className="block w-full rounded-xl border-slate-200 bg-white text-sm h-10"
                                                >
                                                    <option value="Virement">Virement</option>
                                                    <option value="Chèque">Chèque</option>
                                                    <option value="Effet">Effet</option>
                                                    <option value="Espèces">Espèces</option>
                                                    <option value="Carte Bancaire">Carte Bancaire</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Montant ({currencyCode})</label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    required
                                                    value={line.amount}
                                                    onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, amount: parseFloat(e.target.value) || 0 } : l))}
                                                    className="block w-full rounded-xl border-slate-200 bg-white text-sm h-10 font-mono"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Date / Échéance</label>
                                                <input
                                                    type="date"
                                                    value={line.date}
                                                    onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, date: e.target.value } : l))}
                                                    className="block w-full rounded-xl border-slate-200 bg-white text-sm h-10"
                                                />
                                            </div>
                                        </div>
                                        {(line.method === 'Chèque' || line.method === 'Effet' || line.method === 'Virement') && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                                        {line.method === 'Effet' ? "N° d'effet" : line.method === 'Chèque' ? 'N° de chèque' : 'Référence virement'}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={line.reference}
                                                        onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, reference: e.target.value } : l))}
                                                        placeholder="Ex: 1234567"
                                                        className="block w-full rounded-xl border-slate-200 bg-white text-sm h-10 font-mono"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Banque</label>
                                                    <input
                                                        type="text"
                                                        value={line.bankName}
                                                        onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, bankName: e.target.value } : l))}
                                                        placeholder="Ex: Attijariwafa Bank"
                                                        className="block w-full rounded-xl border-slate-200 bg-white text-sm h-10"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <div className="flex items-center justify-between bg-emerald-50 px-4 py-3 rounded-2xl border border-emerald-100">
                                <span className="text-xs font-bold text-emerald-800 uppercase">Total à enregistrer</span>
                                <span className="text-base font-black text-emerald-700 font-mono">
                                    {totalPaymentLinesSum.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                </span>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setSelectedInvoiceForPayment(null)}
                                    className="flex-1 h-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm hover:bg-slate-200"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingPayment || totalPaymentLinesSum <= 0}
                                    className="flex-1 h-11 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {isSavingPayment && <Loader2 size={16} className="animate-spin" />}
                                    <CheckCircle2 size={16} />
                                    {language === 'fr' ? 'Valider le règlement' : 'Confirm Payment'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Action Menu Portal */}
            {activeMenuId && activeInvoice && activeInvoiceInfo && menuPosition && createPortal(
                <div
                    className="absolute z-50 w-56 rounded-2xl bg-white shadow-xl border border-slate-100/80 p-1.5 focus:outline-none"
                    style={{ top: menuPosition.top, left: menuPosition.left, transformOrigin: menuPosition.transformOrigin }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex flex-col gap-0.5">
                        <button
                            onClick={() => { setInvoiceToEdit(activeInvoice); setIsCreateModalOpen(true); setActiveMenuId(null); }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600"
                        >
                            <Pencil size={16} className={`text-emerald-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('edit')}
                        </button>

                        {activeInvoiceInfo.remaining > 0.01 && (
                            <button
                                onClick={() => { openPaymentModal(activeInvoice); setActiveMenuId(null); }}
                                className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600"
                            >
                                <CreditCard size={16} className={`text-emerald-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {language === 'fr' ? 'Enregistrer un paiement' : 'Record Payment'}
                            </button>
                        )}

                        <button
                            onClick={() => {
                                navigate('/suppliers', { state: { supplierId: activeInvoice.supplierId, tab: 'credit' } });
                                setActiveMenuId(null);
                            }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-amber-600"
                        >
                            <ArrowUpRight size={16} className={`text-amber-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {language === 'fr' ? 'Voir crédit fournisseur' : 'View Supplier Credit'}
                        </button>

                        <div className="border-t border-slate-100 my-1 mx-2"></div>

                        <button
                            onClick={() => { handlePrint(activeInvoice); setActiveMenuId(null); }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600"
                        >
                            <Printer size={16} className={`text-neutral-500 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('print')}
                        </button>

                        <button
                            onClick={() => { handleDownload(activeInvoice); setActiveMenuId(null); }}
                            disabled={isDownloading}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 disabled:opacity-50"
                        >
                            {isDownloading ? <Loader2 size={16} className={`animate-spin ${isRTL ? 'ml-3' : 'mr-3'}`} /> : <Download size={16} className={`text-neutral-500 ${isRTL ? 'ml-3' : 'mr-3'}`} />} {t('download')}
                        </button>

                        <button
                            onClick={() => {
                                const supplier = suppliers.find(s => s.id === activeInvoice.supplierId);
                                setSelectedDocForPreview(activeInvoice);
                                setSelectedRecipientForPreview(supplier);
                                setIsPreviewModalOpen(true);
                                setActiveMenuId(null);
                            }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600"
                        >
                            <MessageSquare size={16} className={`text-emerald-500 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('sendWhatsApp')}
                        </button>

                        <div className="border-t border-slate-100 my-1 mx-2"></div>

                        <button
                            onClick={() => { setInvoiceIdToDelete(activeInvoice.id); setIsDeleteModalOpen(true); setActiveMenuId(null); }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-red-600 rounded-xl hover:bg-red-50"
                        >
                            <Trash2 size={16} className={`text-red-500 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('delete')}
                        </button>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default PurchaseInvoices;
