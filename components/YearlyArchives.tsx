import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from './Header';
import {
    Folder,
    FolderOpen,
    ArrowLeft,
    FileText,
    FileBarChart,
    Truck,
    ShoppingBag,
    FileMinus,
    Wallet,
    Search,
    Download,
    Printer,
    MessageSquare,
    ExternalLink,
    Archive,
    Sparkles,
    ChevronRight,
    Calendar,
    Loader2
} from 'lucide-react';
import {
    Invoice,
    Quote,
    DeliveryNote,
    PurchaseOrder,
    CreditNote,
    Expense,
    Client,
    Supplier,
    CompanySettings
} from '../types';
import { extractDocumentYear } from '../utils/yearHelper';
import { useLanguage } from '../contexts/LanguageContext';
import { generatePDF, printDocument, DocumentType } from '../services/pdfService';
import DocumentPreviewModal from './DocumentPreviewModal';

interface YearlyArchivesProps {
    invoices: Invoice[];
    quotes: Quote[];
    deliveryNotes: DeliveryNote[];
    purchaseOrders: PurchaseOrder[];
    creditNotes: CreditNote[];
    expenses: Expense[];
    clients: Client[];
    suppliers: Supplier[];
    companySettings: CompanySettings | null;
}

type CategoryKey = 'invoices' | 'quotes' | 'deliveryNotes' | 'purchaseOrders' | 'creditNotes' | 'expenses';

const YearlyArchives: React.FC<YearlyArchivesProps> = ({
    invoices,
    quotes,
    deliveryNotes,
    purchaseOrders,
    creditNotes,
    expenses,
    clients,
    suppliers,
    companySettings,
}) => {
    const { t, isRTL, language } = useLanguage();
    const navigate = useNavigate();
    const currentYear = new Date().getFullYear();
    const currencyCode = companySettings?.defaultCurrencyCode || 'MAD';
    const locale = language === 'ar' ? 'ar-MA' : language === 'es' ? 'es-ES' : language === 'en' ? 'en-US' : 'fr-FR';

    const [selectedYear, setSelectedYear] = useState<number | null>(null);
    const [activeCategory, setActiveCategory] = useState<CategoryKey>('invoices');
    const [searchTerm, setSearchTerm] = useState('');
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [previewState, setPreviewState] = useState<{
        type: DocumentType;
        doc: any;
        recipient: Client | Supplier | undefined;
    } | null>(null);

    const yearSummaries = useMemo(() => {
        const yearsSet = new Set<number>([currentYear]);

        invoices.forEach((d) => yearsSet.add(extractDocumentYear(d)));
        quotes.forEach((d) => yearsSet.add(extractDocumentYear(d)));
        deliveryNotes.forEach((d) => yearsSet.add(extractDocumentYear(d)));
        purchaseOrders.forEach((d) => yearsSet.add(extractDocumentYear(d)));
        creditNotes.forEach((d) => yearsSet.add(extractDocumentYear(d)));
        expenses.forEach((d) => yearsSet.add(extractDocumentYear(d)));

        const sortedYears = Array.from(yearsSet).sort((a, b) => b - a);

        return sortedYears.map((year) => {
            const yrInvoices = invoices.filter((d) => extractDocumentYear(d) === year);
            const yrQuotes = quotes.filter((d) => extractDocumentYear(d) === year);
            const yrDelivery = deliveryNotes.filter((d) => extractDocumentYear(d) === year);
            const yrOrders = purchaseOrders.filter((d) => extractDocumentYear(d) === year);
            const yrCredits = creditNotes.filter((d) => extractDocumentYear(d) === year);
            const yrExpenses = expenses.filter((d) => extractDocumentYear(d) === year);

            const totalDocs =
                yrInvoices.length +
                yrQuotes.length +
                yrDelivery.length +
                yrOrders.length +
                yrCredits.length +
                yrExpenses.length;

            const totalInvoiced = yrInvoices.reduce((s, i) => s + (i.amount || 0), 0);

            return {
                year,
                isCurrentYear: year === currentYear,
                totalDocs,
                totalInvoiced,
                invoices: yrInvoices,
                quotes: yrQuotes,
                deliveryNotes: yrDelivery,
                purchaseOrders: yrOrders,
                creditNotes: yrCredits,
                expenses: yrExpenses,
            };
        });
    }, [invoices, quotes, deliveryNotes, purchaseOrders, creditNotes, expenses, currentYear]);

    const currentYearData = useMemo(
        () => yearSummaries.find((y) => y.year === selectedYear) || null,
        [yearSummaries, selectedYear]
    );

    const categoryDefs: {
        key: CategoryKey;
        label: string;
        icon: any;
        route: string;
        pdfType?: DocumentType;
        colorClass: string;
    }[] = [
        { key: 'invoices', label: t('invoices'), icon: FileText, route: '/sales/invoices', pdfType: 'Facture', colorClass: 'text-emerald-600 bg-emerald-50' },
        { key: 'quotes', label: t('quotes'), icon: FileBarChart, route: '/sales/quotes', pdfType: 'Devis', colorClass: 'text-blue-600 bg-blue-50' },
        { key: 'deliveryNotes', label: t('deliveryNotes'), icon: Truck, route: '/sales/delivery', pdfType: 'Bon de Livraison', colorClass: 'text-amber-600 bg-amber-50' },
        { key: 'purchaseOrders', label: t('purchaseOrders'), icon: ShoppingBag, route: '/purchases/orders', pdfType: 'Bon de Commande', colorClass: 'text-indigo-600 bg-indigo-50' },
        { key: 'creditNotes', label: t('creditNotes'), icon: FileMinus, route: '/sales/credit-notes', pdfType: 'Avoir', colorClass: 'text-purple-600 bg-purple-50' },
        { key: 'expenses', label: t('expenses'), icon: Wallet, route: '/expenses', colorClass: 'text-rose-600 bg-rose-50' },
    ];

    const activeCategoryDef = categoryDefs.find((c) => c.key === activeCategory) || categoryDefs[0];

    const filteredItems = useMemo(() => {
        if (!currentYearData) return [];
        const rawItems: any[] = currentYearData[activeCategory] || [];
        const term = searchTerm.trim().toLowerCase();
        if (!term) return rawItems;
        return rawItems.filter((item) => {
            const docNum = (item.documentId || item.id || '').toLowerCase();
            const party = (item.clientName || item.supplierName || item.description || item.category || '').toLowerCase();
            const ref = (item.reference || '').toLowerCase();
            return docNum.includes(term) || party.includes(term) || ref.includes(term);
        });
    }, [currentYearData, activeCategory, searchTerm]);

    const getItemAmount = (item: any, cat: CategoryKey): number => {
        if (cat === 'deliveryNotes' || cat === 'purchaseOrders') {
            return item.totalAmount || 0;
        }
        return item.amount || 0;
    };

    const getRecipient = (item: any, cat: CategoryKey): Client | Supplier | undefined => {
        if (cat === 'purchaseOrders') {
            return suppliers.find((s) => s.id === item.supplierId);
        }
        if (item.clientId) {
            return clients.find((c) => c.id === item.clientId);
        }
        return undefined;
    };

    const handleDownloadDoc = async (item: any) => {
        if (!activeCategoryDef.pdfType) return;
        setDownloadingId(item.id);
        try {
            const recipient = getRecipient(item, activeCategory);
            await generatePDF(activeCategoryDef.pdfType, item, companySettings, recipient);
        } catch (err: any) {
            console.error('Archive PDF download error:', err);
        } finally {
            setDownloadingId(null);
        }
    };

    const handlePrintDoc = (item: any) => {
        if (!activeCategoryDef.pdfType) return;
        try {
            const recipient = getRecipient(item, activeCategory);
            printDocument(activeCategoryDef.pdfType, item, companySettings, recipient);
        } catch (err: any) {
            console.error('Archive PDF print error:', err);
        }
    };

    const handlePreviewDoc = (item: any) => {
        if (!activeCategoryDef.pdfType) return;
        const recipient = getRecipient(item, activeCategory);
        setPreviewState({
            type: activeCategoryDef.pdfType,
            doc: item,
            recipient,
        });
    };

    const formatMoney = (val: number) =>
        val.toLocaleString(locale, { style: 'currency', currency: currencyCode });

    return (
        <div dir={isRTL ? 'rtl' : 'ltr'} className="pb-12">
            <Header title={t('yearlyArchives')} />

            {previewState && (
                <DocumentPreviewModal
                    isOpen={Boolean(previewState)}
                    onClose={() => setPreviewState(null)}
                    type={previewState.type}
                    doc={previewState.doc}
                    settings={companySettings}
                    recipient={previewState.recipient}
                />
            )}

            {selectedYear === null || !currentYearData ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {yearSummaries.map((yr) => (
                        <button
                            key={yr.year}
                            type="button"
                            onClick={() => {
                                setSelectedYear(yr.year);
                                setActiveCategory('invoices');
                                setSearchTerm('');
                            }}
                            className={`group relative overflow-hidden rounded-2xl bg-white p-6 text-left rtl:text-right shadow-sm ring-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${
                                yr.isCurrentYear
                                    ? 'ring-emerald-200 hover:ring-emerald-400'
                                    : 'ring-neutral-200 hover:ring-amber-300'
                            }`}
                        >
                            <div
                                className={`absolute top-0 left-0 right-0 h-1.5 ${
                                    yr.isCurrentYear
                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                                        : 'bg-gradient-to-r from-amber-400 to-orange-400'
                                }`}
                            />

                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5">
                                    <div
                                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${
                                            yr.isCurrentYear
                                                ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100'
                                                : 'bg-amber-50 text-amber-600 ring-1 ring-amber-100'
                                        }`}
                                    >
                                        <Folder className="h-7 w-7 fill-current/15" />
                                    </div>
                                    <div>
                                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                            {t('folder')}
                                        </span>
                                        <h3 className="text-2xl font-extrabold tracking-tight text-slate-900">
                                            {yr.year}
                                        </h3>
                                    </div>
                                </div>

                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                                        yr.isCurrentYear
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                    }`}
                                >
                                    {yr.isCurrentYear ? (
                                        <>
                                            <Sparkles className="h-3 w-3" />
                                            {t('currentYear')}
                                        </>
                                    ) : (
                                        <>
                                            <Archive className="h-3 w-3" />
                                            {t('archivedYear')}
                                        </>
                                    )}
                                </span>
                            </div>

                            {/* Breakdown grid inside each annual folder card */}
                            <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center justify-between">
                                    <span className="text-slate-500 truncate">{t('invoices')}</span>
                                    <span className="font-bold text-slate-900">{yr.invoices.length}</span>
                                </div>
                                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center justify-between">
                                    <span className="text-slate-500 truncate">{t('quotes')}</span>
                                    <span className="font-bold text-slate-900">{yr.quotes.length}</span>
                                </div>
                                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center justify-between">
                                    <span className="text-slate-500 truncate">BL</span>
                                    <span className="font-bold text-slate-900">{yr.deliveryNotes.length}</span>
                                </div>
                                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center justify-between">
                                    <span className="text-slate-500 truncate">BC / {t('creditNotes')}</span>
                                    <span className="font-bold text-slate-900">{yr.purchaseOrders.length + yr.creditNotes.length}</span>
                                </div>
                            </div>

                            <div className="mt-4 pt-4 border-t border-slate-100 flex items-end justify-between gap-2">
                                <div>
                                    <p className="text-xs text-slate-500 font-medium">
                                        <span className="font-bold text-slate-800">{yr.totalDocs}</span>{' '}
                                        {yr.totalDocs === 1 ? t('documentCountSingle') : t('documentsCount')}
                                    </p>
                                    <p className="mt-0.5 text-sm font-extrabold text-emerald-700">
                                        {formatMoney(yr.totalInvoiced)}
                                    </p>
                                </div>

                                <span className={`inline-flex items-center gap-1 text-xs font-bold ${yr.isCurrentYear ? 'text-emerald-600' : 'text-amber-600'}`}>
                                    <span>{t('openFolder')}</span>
                                    <ChevronRight className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 ${isRTL ? 'rotate-180' : ''}`} />
                                </span>
                            </div>
                        </button>
                    ))}
                </div>
            ) : (
                <div className="space-y-5">
                    {/* Top Breadcrumb Bar */}
                    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedYear(null);
                                    setSearchTerm('');
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-200 transition-colors"
                            >
                                <ArrowLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
                                <span>{t('backToFolders')}</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <div className={`p-1.5 rounded-lg ${currentYearData.isCurrentYear ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                                    <FolderOpen className="h-5 w-5" />
                                </div>
                                <h2 className="text-lg font-extrabold text-slate-900">
                                    {t('folder')} {currentYearData.year}
                                </h2>
                                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${currentYearData.isCurrentYear ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                    {currentYearData.isCurrentYear ? t('currentYear') : t('archivedYear')}
                                </span>
                            </div>
                        </div>

                        {yearSummaries.length > 1 && (
                            <div className="flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-slate-400" />
                                <select
                                    value={selectedYear}
                                    onChange={(e) => {
                                        setSelectedYear(Number(e.target.value));
                                        setSearchTerm('');
                                    }}
                                    className="rounded-lg border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs sm:text-sm font-bold text-slate-800 focus:border-emerald-500 focus:ring-emerald-500"
                                >
                                    {yearSummaries.map((y) => (
                                        <option key={y.year} value={y.year}>
                                            {t('folder')} {y.year}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    {/* Sub-folders (Categories inside the selected year) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {categoryDefs.map((cat) => {
                            const Icon = cat.icon;
                            const count = currentYearData[cat.key].length;
                            const isActive = activeCategory === cat.key;
                            return (
                                <button
                                    key={cat.key}
                                    type="button"
                                    onClick={() => {
                                        setActiveCategory(cat.key);
                                        setSearchTerm('');
                                    }}
                                    className={`flex flex-col items-start p-3.5 rounded-xl border-2 text-left rtl:text-right transition-all ${
                                        isActive
                                            ? 'border-emerald-500 bg-emerald-50/60 shadow-sm'
                                            : 'border-slate-200 bg-white hover:border-slate-300'
                                    }`}
                                >
                                    <div className="flex w-full items-center justify-between mb-2">
                                        <div className={`p-2 rounded-lg ${cat.colorClass}`}>
                                            <Icon className="h-4 w-4" />
                                        </div>
                                        <span className={`text-sm font-extrabold ${isActive ? 'text-emerald-700' : 'text-slate-700'}`}>
                                            {count}
                                        </span>
                                    </div>
                                    <span className="text-xs font-bold text-slate-800 truncate w-full">
                                        {cat.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Documents list for selected year & category */}
                    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-neutral-200">
                        <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="relative flex-1">
                                <div className={`pointer-events-none absolute inset-y-0 flex items-center ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'}`}>
                                    <Search className="h-5 w-5 text-neutral-400" />
                                </div>
                                <input
                                    type="search"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder={t('search')}
                                    className={`block w-full rounded-lg border-neutral-300 py-2 text-neutral-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 sm:text-sm ${isRTL ? 'pr-10' : 'pl-10'}`}
                                />
                            </div>

                            {activeCategory !== 'expenses' && (
                                <button
                                    type="button"
                                    onClick={() => navigate(activeCategoryDef.route, { state: { year: selectedYear } })}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
                                >
                                    <span>{t('openSection')}</span>
                                    <ExternalLink className="h-4 w-4" />
                                </button>
                            )}
                        </div>

                        {filteredItems.length === 0 ? (
                            <div className="py-16 px-6 text-center">
                                <Folder className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                                <p className="text-sm font-bold text-slate-700">
                                    {activeCategoryDef.label} ({selectedYear}) — 0
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Desktop Table */}
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="min-w-full divide-y divide-neutral-200">
                                        <thead className="bg-neutral-50">
                                            <tr>
                                                <th className="px-6 py-3 text-left rtl:text-right text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                                    {activeCategory === 'expenses' ? t('category') : '#'}
                                                </th>
                                                <th className="px-6 py-3 text-left rtl:text-right text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                                    {t('date')}
                                                </th>
                                                <th className="px-6 py-3 text-left rtl:text-right text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                                    {activeCategory === 'purchaseOrders'
                                                        ? t('supplier')
                                                        : activeCategory === 'expenses'
                                                        ? t('description')
                                                        : t('client')}
                                                </th>
                                                <th className="px-6 py-3 text-right rtl:text-left text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                                    {t('amount')}
                                                </th>
                                                {activeCategory !== 'expenses' && (
                                                    <th className="px-6 py-3 text-right rtl:text-left text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                                        {t('actions')}
                                                    </th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-200 bg-white">
                                            {filteredItems.map((item: any) => (
                                                <tr key={item.id} className="hover:bg-emerald-50/50 transition-colors">
                                                    <td className="whitespace-nowrap px-6 py-4 text-sm font-bold text-emerald-600">
                                                        {activeCategory === 'expenses' ? item.category : item.documentId || item.id}
                                                    </td>
                                                    <td className="whitespace-nowrap px-6 py-4 text-sm text-neutral-500">
                                                        {item.date ? new Date(item.date).toLocaleDateString('fr-FR') : '-'}
                                                    </td>
                                                    <td className="whitespace-nowrap px-6 py-4 text-sm text-neutral-800 font-medium">
                                                        {activeCategory === 'purchaseOrders'
                                                            ? item.supplierName
                                                            : activeCategory === 'expenses'
                                                            ? item.description
                                                            : item.clientName}
                                                    </td>
                                                    <td className="whitespace-nowrap px-6 py-4 text-sm font-bold text-neutral-900 text-right rtl:text-left">
                                                        {formatMoney(getItemAmount(item, activeCategory))}
                                                    </td>
                                                    {activeCategory !== 'expenses' && (
                                                        <td className="whitespace-nowrap px-6 py-4 text-right rtl:text-left">
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handlePreviewDoc(item)}
                                                                    title={t('sendWhatsApp')}
                                                                    className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                                                                >
                                                                    <MessageSquare className="h-4 w-4" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDownloadDoc(item)}
                                                                    disabled={downloadingId === item.id}
                                                                    title={t('download')}
                                                                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
                                                                >
                                                                    {downloadingId === item.id ? (
                                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                                    ) : (
                                                                        <Download className="h-4 w-4" />
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handlePrintDoc(item)}
                                                                    title={t('print')}
                                                                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                                                                >
                                                                    <Printer className="h-4 w-4" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile Card List */}
                                <div className="md:hidden divide-y divide-neutral-200">
                                    {filteredItems.map((item: any) => (
                                        <div key={item.id} className="p-4 space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <p className="text-sm font-bold text-emerald-600">
                                                        {activeCategory === 'expenses' ? item.category : item.documentId || item.id}
                                                    </p>
                                                    <p className="text-xs text-neutral-500">
                                                        {item.date ? new Date(item.date).toLocaleDateString('fr-FR') : '-'}
                                                    </p>
                                                </div>
                                                <p className="text-sm font-extrabold text-neutral-900">
                                                    {formatMoney(getItemAmount(item, activeCategory))}
                                                </p>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pt-1">
                                                <p className="text-sm font-medium text-neutral-800 truncate">
                                                    {activeCategory === 'purchaseOrders'
                                                        ? item.supplierName
                                                        : activeCategory === 'expenses'
                                                        ? item.description
                                                        : item.clientName}
                                                </p>
                                                {activeCategory !== 'expenses' && (
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => handlePreviewDoc(item)}
                                                            className="p-2 rounded-lg bg-emerald-50 text-emerald-600"
                                                            title={t('sendWhatsApp')}
                                                        >
                                                            <MessageSquare className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDownloadDoc(item)}
                                                            disabled={downloadingId === item.id}
                                                            className="p-2 rounded-lg bg-slate-100 text-slate-600"
                                                            title={t('download')}
                                                        >
                                                            {downloadingId === item.id ? (
                                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                            ) : (
                                                                <Download className="h-4 w-4" />
                                                            )}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default YearlyArchives;
