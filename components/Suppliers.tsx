
import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from './Header';
import AddSupplierModal from './AddSupplierModal';
import ImportSuppliersModal from './ImportSuppliersModal';
import ConfirmationModal from './ConfirmationModal';
import { Plus, Pencil, Trash2, Building2, User, Search, ChevronLeft, ChevronRight, Upload, Landmark, AlertCircle, Clock, CheckCircle2, Wallet, ArrowUpRight, FileText, Calendar, CreditCard, X, Loader2 } from 'lucide-react';
import { Supplier, PurchaseOrder, PurchaseOrderStatus, Expense, CompanySettings } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { getPurchaseStatusInfo, isPurchaseInvoice, PurchasePaymentState } from '../utils/purchaseStatusHelper';

interface SupplierPaymentLineInput {
    id: string;
    amount: number;
    method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire';
    reference: string;
    bankName: string;
    date: string;
}

interface SuppliersProps {
    companySettings?: CompanySettings | null;
    suppliers: Supplier[];
    purchaseOrders: PurchaseOrder[];
    onUpdatePurchaseOrder: (order: PurchaseOrder) => void;
    onRecordPurchasePayment?: (order: PurchaseOrder, lines: SupplierPaymentLineInput[]) => Promise<void> | void;
    onAddExpense: (expense: Omit<Expense, 'id'>) => void;
    onAddSupplier: (supplier: Omit<Supplier, 'id' | 'supplierCode'>) => void;
    onUpdateSupplier: (supplier: Supplier) => void;
    onDeleteSupplier: (supplierId: string) => void;
    onDeleteSuppliers: (supplierIds: string[]) => void;
}

const Suppliers: React.FC<SuppliersProps> = ({ 
    suppliers, purchaseOrders, onUpdatePurchaseOrder, onRecordPurchasePayment, onAddExpense, onAddSupplier, onUpdateSupplier, onDeleteSupplier, onDeleteSuppliers, companySettings }) => {
    const { t, isRTL, language } = useLanguage();
    const location = useLocation();
    const navigate = useNavigate();
    const currencyCode = companySettings?.defaultCurrencyCode || 'MAD';
    const [activeTab, setActiveTab] = useState<'list' | 'credit'>('list');
    const [creditViewMode, setCreditViewMode] = useState<'invoices' | 'suppliers'>('invoices');
    const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'all' | PurchasePaymentState>('all');
    const [selectedSupplierForCredit, setSelectedSupplierForCredit] = useState<string | null>(null);
    const [supplierDocFilter, setSupplierDocFilter] = useState<'all' | PurchasePaymentState>('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [supplierToEdit, setSupplierToEdit] = useState<Supplier | null>(null);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [supplierIdToDelete, setSupplierIdToDelete] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
    const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
    const [paymentModalOrder, setPaymentModalOrder] = useState<PurchaseOrder | null>(null);
    const [paymentLines, setPaymentLines] = useState<SupplierPaymentLineInput[]>([]);
    const [isSavingPayment, setIsSavingPayment] = useState(false);

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const filteredSuppliers = suppliers.filter(supplier => {
        const term = searchTerm.toLowerCase();
        return (
            (supplier.name?.toLowerCase() || '').includes(term) ||
            (supplier.company?.toLowerCase() || '').includes(term) ||
            (supplier.email?.toLowerCase() || '').includes(term) ||
            (supplier.phone?.toLowerCase() || '').includes(term) ||
            (supplier.supplierCode?.toLowerCase() || '').includes(term) ||
            (supplier.ice?.toLowerCase() || '').includes(term)
        );
    });

    // Reset to first page when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm]);

    // Handle navigation from other sections
    useEffect(() => {
        if (location.state && (location.state as any).tab === 'credit') {
            setActiveTab('credit');
            if ((location.state as any).supplierId) {
                setSelectedSupplierForCredit((location.state as any).supplierId);
            }
        }
    }, [location.state]);

    // Pagination Logic
    const totalPages = Math.ceil(filteredSuppliers.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedSuppliers = filteredSuppliers.slice(startIndex, startIndex + itemsPerPage);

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

    const handleAddClick = () => {
        setSupplierToEdit(null);
        setIsModalOpen(true);
    };

    const handleEditClick = (supplier: Supplier) => {
        setSupplierToEdit(supplier);
        setIsModalOpen(true);
    };

    const handleDeleteClick = (supplierId: string) => {
        setSupplierIdToDelete(supplierId);
        setIsConfirmOpen(true);
    };

    const confirmDeletion = () => {
        if (supplierIdToDelete) {
            onDeleteSupplier(supplierIdToDelete);
        }
        setIsConfirmOpen(false);
        setSupplierIdToDelete(null);
    };

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) {
            setSelectedSupplierIds(filteredSuppliers.map(s => s.id));
        } else {
            setSelectedSupplierIds([]);
        }
    };

    const handleSelectSupplier = (supplierId: string) => {
        setSelectedSupplierIds(prev =>
            prev.includes(supplierId)
                ? prev.filter(id => id !== supplierId)
                : [...prev, supplierId]
        );
    };

    const handleBulkDelete = () => {
        if (selectedSupplierIds.length > 0) {
            setIsBulkConfirmOpen(true);
        }
    };

    const confirmBulkDeletion = () => {
        onDeleteSuppliers(selectedSupplierIds);
        setSelectedSupplierIds([]);
        setIsBulkConfirmOpen(false);
    };

    const handleSaveSupplier = (supplierData: Omit<Supplier, 'id' | 'supplierCode'>, id?: string) => {
        if (id) {
            const existingSupplier = suppliers.find(s => s.id === id);
            if (existingSupplier) {
                onUpdateSupplier({ ...existingSupplier, ...supplierData });
            }
        } else {
            onAddSupplier(supplierData);
        }
        setIsModalOpen(false);
    };

    // Active supplier purchase documents (exclude cancelled & BCs already converted into a Facture d'Achat)
    const activePurchaseDocs = useMemo(() => {
        return purchaseOrders
            .filter(order => order.status !== PurchaseOrderStatus.Cancelled && !order.convertedInvoiceId)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [purchaseOrders]);

    // Credit Calculations
    const supplierDebts = useMemo(() => {
        const debts: Record<string, {
            total: number;
            paid: number;
            balance: number;
            overdue: number;
            count: number;
            invoiceCount: number;
            hasUnpaid: boolean;
            hasPartial: boolean;
            hasOverdue: boolean;
            status: 'unpaid' | 'partial' | 'overdue' | 'paid';
        }> = {};

        activePurchaseDocs.forEach(order => {
            if (!debts[order.supplierId]) {
                debts[order.supplierId] = {
                    total: 0, paid: 0, balance: 0, overdue: 0,
                    count: 0, invoiceCount: 0,
                    hasUnpaid: false, hasPartial: false, hasOverdue: false,
                    status: 'paid'
                };
            }

            const info = getPurchaseStatusInfo(order, language);
            debts[order.supplierId].total += info.total;
            debts[order.supplierId].paid += info.paid;
            debts[order.supplierId].balance += info.remaining;
            debts[order.supplierId].count += 1;
            if (isPurchaseInvoice(order)) {
                debts[order.supplierId].invoiceCount += 1;
            }

            if (info.remaining > 0.01) {
                if (info.paid > 0.01) {
                    debts[order.supplierId].hasPartial = true;
                } else {
                    debts[order.supplierId].hasUnpaid = true;
                }
            }

            if (info.isOverdue) {
                debts[order.supplierId].overdue += info.remaining;
                debts[order.supplierId].hasOverdue = true;
            }
        });

        Object.keys(debts).forEach(id => {
            const d = debts[id];
            if (d.balance > 0.01) {
                if (d.hasOverdue) {
                    d.status = 'overdue';
                } else if (d.hasPartial) {
                    d.status = 'partial';
                } else {
                    d.status = 'unpaid';
                }
            } else {
                d.status = 'paid';
            }
        });

        return debts;
    }, [activePurchaseDocs, language]);

    const totalDebt = Object.values(supplierDebts).reduce((acc, d: any) => acc + d.balance, 0);
    const totalOverdue = Object.values(supplierDebts).reduce((acc, d: any) => acc + d.overdue, 0);

    const [creditFilter, setCreditFilter] = useState<'all' | 'unpaid' | 'partial' | 'overdue' | 'paid'>('all');

    const filteredSupplierDebts = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return suppliers.filter(s => {
            const debt = supplierDebts[s.id];
            if (!debt || debt.count === 0) return false;
            if (creditFilter !== 'paid' && creditFilter !== 'all' && debt.balance <= 0.01) return false;
            if (creditFilter === 'all' && debt.balance <= 0.01 && debt.invoiceCount === 0) return false;

            const matchesSearch = (
                (s.name?.toLowerCase() || '').includes(term) ||
                (s.company?.toLowerCase() || '').includes(term) ||
                (s.supplierCode?.toLowerCase() || '').includes(term)
            );
            if (!matchesSearch) return false;

            if (creditFilter === 'all') return true;
            if (creditFilter === 'overdue') return debt.hasOverdue;
            if (creditFilter === 'unpaid') return debt.hasUnpaid;
            if (creditFilter === 'partial') return debt.hasPartial;
            if (creditFilter === 'paid') return debt.balance <= 0.01;
            return true;
        });
    }, [suppliers, supplierDebts, creditFilter, searchTerm]);

    const filteredCreditDocuments = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        return activePurchaseDocs.filter(doc => {
            const info = getPurchaseStatusInfo(doc, language);
            if (invoiceStatusFilter !== 'all' && info.state !== invoiceStatusFilter) return false;
            if (!term) return true;
            const ref = (doc.reference || doc.lineItems?.[0]?.reference || '').toLowerCase();
            const method = (doc.paymentMethod || doc.lineItems?.[0]?.paymentMethod || '').toLowerCase();
            return (
                (doc.documentId || doc.id).toLowerCase().includes(term) ||
                (doc.supplierName || '').toLowerCase().includes(term) ||
                ref.includes(term) ||
                method.includes(term)
            );
        });
    }, [activePurchaseDocs, invoiceStatusFilter, searchTerm, language]);

    const openPaymentModalForOrder = (order: PurchaseOrder) => {
        const remaining = Math.max(0, Number(((order.totalAmount || 0) - (order.amountPaid || 0)).toFixed(2)));
        const validMethods = ['Virement', 'Chèque', 'Effet', 'Espèces', 'Carte Bancaire'];
        const rawMethod = order.paymentMethod || order.lineItems?.[0]?.paymentMethod || 'Virement';
        const defaultMethod = (validMethods.includes(rawMethod) ? rawMethod : 'Virement') as SupplierPaymentLineInput['method'];
        setPaymentModalOrder(order);
        setPaymentLines([{
            id: `spay-${Date.now()}`,
            amount: remaining,
            method: defaultMethod,
            reference: '',
            bankName: '',
            date: new Date().toISOString().split('T')[0]
        }]);
    };

    const handleConfirmSupplierPayment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!paymentModalOrder) return;
        const validLines = paymentLines.filter(l => Number(l.amount) > 0);
        if (validLines.length === 0) return;

        setIsSavingPayment(true);
        try {
            if (onRecordPurchasePayment) {
                await onRecordPurchasePayment(paymentModalOrder, validLines);
            } else {
                const totalAdded = validLines.reduce((sum, l) => sum + Number(l.amount), 0);
                const newPaid = (paymentModalOrder.amountPaid || 0) + totalAdded;
                onUpdatePurchaseOrder({
                    ...paymentModalOrder,
                    amountPaid: newPaid,
                    status: newPaid >= paymentModalOrder.totalAmount - 0.01 ? PurchaseOrderStatus.Paid : paymentModalOrder.status
                });
                const supplier = suppliers.find(s => s.id === paymentModalOrder.supplierId);
                const supplierName = supplier ? (supplier.company || supplier.name) : 'Fournisseur';
                const docLabel = isPurchaseInvoice(paymentModalOrder) ? "Facture d'Achat" : 'BC';
                onAddExpense({
                    date: validLines[0].date || new Date().toISOString().split('T')[0],
                    description: `Paiement ${docLabel} #${paymentModalOrder.documentId || paymentModalOrder.id} - ${supplierName}`,
                    amount: totalAdded,
                    category: 'Achats',
                    purchaseOrderId: paymentModalOrder.id
                });
            }
            setPaymentModalOrder(null);
            setPaymentLines([]);
        } finally {
            setIsSavingPayment(false);
        }
    };

    return (
        <div className="space-y-6">
            <Header title={t('suppliers')}>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => setIsImportOpen(true)}
                        className="inline-flex items-center gap-x-2 rounded-lg bg-white px-3 py-2 md:px-3.5 md:py-2.5 text-sm font-semibold text-neutral-900 shadow-sm ring-1 ring-inset ring-neutral-300 hover:bg-neutral-50 transition-all duration-200 ease-in-out hover:scale-[1.02] active:scale-[0.97]"
                    >
                        <Upload className="h-5 w-5" />
                        <span className="hidden sm:inline">{t('import')}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleAddClick}
                        className="inline-flex items-center gap-x-2 rounded-lg bg-emerald-600 px-3 py-2 md:px-3.5 md:py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 transition-all duration-200 ease-in-out hover:scale-[1.02] active:scale-[0.97]"
                    >
                        <Plus className="h-5 w-5" />
                        <span className="hidden sm:inline">{t('addSupplier')}</span>
                        <span className="sm:hidden">{t('add')}</span>
                    </button>
                </div>
            </Header>

            {/* Debt Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                        <Landmark size={24} />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{language === 'fr' ? 'Dette Totale' : 'Total Debt'}</p>
                        <p className="text-xl font-black text-slate-900">
                            {totalDebt.toLocaleString(language === 'ar' ? 'ar-MA' : 'fr-FR', { minimumFractionDigits: 2 })} <span className="text-sm font-bold text-slate-400">{companySettings?.defaultCurrencyCode || 'MAD'}</span>
                        </p>
                    </div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
                        <AlertCircle size={24} />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{language === 'fr' ? 'Dette en Retard' : 'Overdue Debt'}</p>
                        <p className="text-xl font-black text-red-600">
                            {totalOverdue.toLocaleString(language === 'ar' ? 'ar-MA' : 'fr-FR', { minimumFractionDigits: 2 })} <span className="text-sm font-bold text-red-300">{companySettings?.defaultCurrencyCode || 'MAD'}</span>
                        </p>
                    </div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                        <Clock size={24} />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{language === 'fr' ? 'Fournisseurs avec Crédit' : 'Suppliers with Credit'}</p>
                        <p className="text-xl font-black text-slate-900">
                            {Object.values(supplierDebts).filter((d: any) => d.balance > 0).length} <span className="text-sm font-bold text-slate-400">{t('suppliers')}</span>
                        </p>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex p-1 bg-slate-100 rounded-xl w-fit">
                <button
                    onClick={() => setActiveTab('list')}
                    className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${
                        activeTab === 'list' 
                        ? 'bg-white text-emerald-600 shadow-sm' 
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                    {t('suppliers')}
                </button>
                <button
                    onClick={() => setActiveTab('credit')}
                    className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${
                        activeTab === 'credit' 
                        ? 'bg-white text-emerald-600 shadow-sm' 
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                >
                    {language === 'fr' ? 'Crédit Fournisseur' : 'Supplier Credit'}
                </button>
            </div>

            {activeTab === 'list' ? (
                <>
                    <ImportSuppliersModal
                        isOpen={isImportOpen}
                        onClose={() => setIsImportOpen(false)}
                        onImport={(importedSuppliers) => {
                            importedSuppliers.forEach(supplier => onAddSupplier(supplier));
                        }}
                    />

                    <AddSupplierModal
                        isOpen={isModalOpen}
                        onClose={() => setIsModalOpen(false)}
                        onSave={handleSaveSupplier}
                        supplierToEdit={supplierToEdit}
                    />

                    <ConfirmationModal
                        isOpen={isConfirmOpen}
                        onClose={() => setIsConfirmOpen(false)}
                        onConfirm={confirmDeletion}
                    />

                    <ConfirmationModal
                        isOpen={isBulkConfirmOpen}
                        onClose={() => setIsBulkConfirmOpen(false)}
                        onConfirm={confirmBulkDeletion}
                        title={t('confirmBulkDelete')}
                        message={t('confirmBulkDeleteMessage', { count: selectedSupplierIds.length })}
                    />

                    <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-neutral-200">
                 <div className="p-4 border-b border-neutral-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="relative flex-1">
                            <div className={`pointer-events-none absolute inset-y-0 flex items-center ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'}`}>
                               <Search className="h-5 w-5 text-neutral-400" aria-hidden="true" />
                            </div>
                            <input
                                type="search"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder={t('search')}
                                className={`block w-full rounded-lg border-neutral-300 py-2 text-neutral-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 sm:text-sm ${isRTL ? 'pr-10' : 'pl-10'}`}
                            />
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                            <div className="md:hidden flex items-center gap-2 bg-neutral-50 px-3 py-2 rounded-lg border border-neutral-200">
                                <input
                                    type="checkbox"
                                    checked={selectedSupplierIds.length === filteredSuppliers.length && filteredSuppliers.length > 0}
                                    onChange={handleSelectAll}
                                    className="h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-600"
                                />
                                <span className="text-xs font-medium text-neutral-500">{t('selectAll')}</span>
                            </div>
                            {selectedSupplierIds.length > 0 && (
                                <button
                                    onClick={handleBulkDelete}
                                    className="inline-flex items-center gap-x-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 shadow-sm hover:bg-red-100 ring-1 ring-inset ring-red-200 transition-all duration-200"
                                >
                                    <Trash2 className="h-4 w-4" />
                                    <span>{t('deleteSelected')} ({selectedSupplierIds.length})</span>
                                </button>
                            )}
                        </div>
                    </div>
                 </div>

                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-neutral-200">
                    {paginatedSuppliers.length > 0 ? (
                        paginatedSuppliers.map((supplier) => {
                            const isCompany = supplier.type === 'Entreprise' || (!supplier.type && supplier.company);
                            return (
                                <div key={supplier.id} className={`p-4 space-y-3 hover:bg-emerald-50/60 transition-colors duration-200 ${selectedSupplierIds.includes(supplier.id) ? 'bg-emerald-50/40' : ''}`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center space-x-3 rtl:space-x-reverse">
                                            <input
                                                type="checkbox"
                                                checked={selectedSupplierIds.includes(supplier.id)}
                                                onChange={() => handleSelectSupplier(supplier.id)}
                                                className="h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-600"
                                            />
                                            <div className={`flex-shrink-0 h-10 w-10 rounded-full flex items-center justify-center ${isCompany ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                {isCompany ? <Building2 size={20} /> : <User size={20} />}
                                            </div>
                                            <div>
                                                <div className="flex flex-col">
                                                    <div className="text-sm font-medium text-neutral-900 leading-tight">
                                                        {isCompany ? supplier.company : supplier.name}
                                                    </div>
                                                    {supplierDebts[supplier.id]?.balance > 0 && (
                                                        <div className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-black px-1 py-0.5 rounded-md w-fit ${supplierDebts[supplier.id].status === 'partial' ? 'bg-amber-50 text-amber-600 border border-amber-100' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                                                            <Wallet size={10} />
                                                            {supplierDebts[supplier.id].balance.toLocaleString(undefined, { minimumFractionDigits: 2 })} {companySettings?.defaultCurrencyCode || 'MAD'}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="text-xs font-mono text-neutral-500">{supplier.supplierCode}</div>
                                            </div>
                                        </div>
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${isCompany ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                            {isCompany ? t('enterprise') : t('individual')}
                                        </span>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-2 text-xs text-neutral-500">
                                        <div>
                                            <div className="font-medium text-neutral-700">{t('contact')}</div>
                                            <div>{isCompany ? supplier.name : '-'}</div>
                                        </div>
                                        <div>
                                            <div className="font-medium text-neutral-700">{t('coordinates')}</div>
                                            <div className="truncate">{supplier.email}</div>
                                            <div>{supplier.phone}</div>
                                        </div>
                                    </div>

                                        <div className="flex items-center justify-end space-x-2 rtl:space-x-reverse pt-2 border-t border-neutral-100">
                                            {supplierDebts[supplier.id]?.balance > 0 && (
                                                <button 
                                                    onClick={() => {
                                                        setSelectedSupplierForCredit(supplier.id);
                                                        setActiveTab('credit');
                                                    }} 
                                                    className="p-2 text-amber-600 hover:bg-amber-100 rounded-md transition-colors flex items-center gap-1 text-xs font-bold"
                                                >
                                                    <ArrowUpRight size={16} />
                                                    {language === 'fr' ? 'Crédit' : 'Credit'}
                                                </button>
                                            )}
                                            <button 
                                                onClick={() => handleEditClick(supplier)} 
                                                className="p-2 text-emerald-600 hover:bg-emerald-100 rounded-md transition-colors flex items-center gap-1 text-xs font-medium"
                                            >
                                            <Pencil size={16} />
                                            {t('edit')}
                                        </button>
                                        <button 
                                            onClick={() => handleDeleteClick(supplier.id)} 
                                            className="p-2 text-red-600 hover:bg-red-100 rounded-md transition-colors flex items-center gap-1 text-xs font-medium"
                                        >
                                            <Trash2 size={16} />
                                            {t('delete')}
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="text-center py-10 px-4">
                            <Building2 className="h-12 w-12 text-slate-200 mx-auto mb-3" strokeWidth={1.5} />
                            <h3 className="text-sm font-bold text-slate-800">
                                {searchTerm ? t('noFinancialData') : t('noSuppliers')}
                            </h3>
                        </div>
                    )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                            <tr>
                                <th scope="col" className="px-6 py-3 hidden md:table-cell">
                                    <input
                                        type="checkbox"
                                        checked={selectedSupplierIds.length === filteredSuppliers.length && filteredSuppliers.length > 0}
                                        onChange={handleSelectAll}
                                        className="h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-600"
                                    />
                                </th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('code')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('supplier')} / {t('company')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('contact')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('coordinates')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('type')}</th>
                                <th scope="col" className="relative px-6 py-3 text-right"><span className="sr-only">{t('actions')}</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 bg-white">
                            {paginatedSuppliers.length > 0 ? (
                                paginatedSuppliers.map((supplier) => {
                                    const isCompany = supplier.type === 'Entreprise' || (!supplier.type && supplier.company);

                                    return (
                                    <tr key={supplier.id} className={`hover:bg-emerald-50/60 transition-colors duration-200 ${selectedSupplierIds.includes(supplier.id) ? 'bg-emerald-50/40' : ''}`}>
                                        <td className="px-6 py-4">
                                            <input
                                                type="checkbox"
                                                checked={selectedSupplierIds.includes(supplier.id)}
                                                onChange={() => handleSelectSupplier(supplier.id)}
                                                className="h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-600"
                                            />
                                        </td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm md:text-base text-neutral-500 font-mono ${isRTL ? 'text-right' : 'text-left'}`}>{supplier.supplierCode}</td>
                                        <td className={`px-6 py-4 ${isRTL ? 'text-right' : 'text-left'}`}>
                                            <div className={`flex items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                                                <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${isCompany ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                    {isCompany ? <Building2 size={16} /> : <User size={16} />}
                                                </div>
                                                <div className={`${isRTL ? 'mr-3' : 'ml-3'}`}>
                                                    <div className="flex flex-col">
                                                        <div className="text-sm md:text-base font-medium text-neutral-900 leading-tight">
                                                            {isCompany ? supplier.company : supplier.name}
                                                        </div>
                                                        {supplierDebts[supplier.id]?.balance > 0 && (
                                                            <div className={`mt-0.5 inline-flex items-center gap-1 w-fit text-[10px] font-black px-1.5 py-0.5 rounded-md ${supplierDebts[supplier.id].status === 'partial' ? 'bg-amber-50 text-amber-600 border border-amber-100' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                                                                <Wallet size={10} />
                                                                {supplierDebts[supplier.id].balance.toLocaleString(undefined, { minimumFractionDigits: 2 })} {companySettings?.defaultCurrencyCode || 'MAD'} 
                                                                <span className="opacity-70 ml-1">({supplierDebts[supplier.id].status === 'partial' ? (language === 'fr' ? 'Avance' : 'Adv.') : (language === 'fr' ? 'Non payé' : 'Unpaid')})</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                    {isCompany && supplier.ice && (
                                                        <div className="text-xs text-neutral-500">{t('ice')}: {supplier.ice}</div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm md:text-base text-neutral-600 ${isRTL ? 'text-right' : 'text-left'}`}>
                                            {isCompany ? supplier.name : '-'}
                                        </td>
                                        <td className={`px-6 py-4 text-sm md:text-base text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>
                                            <div>{supplier.email}</div>
                                            <div>{supplier.phone}</div>
                                        </td>
                                         <td className={`whitespace-nowrap px-6 py-4 text-sm md:text-base ${isRTL ? 'text-right' : 'text-left'}`}>
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${isCompany ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                                {isCompany ? t('enterprise') : t('individual')}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium">
                                            <div className={`flex items-center justify-end space-x-2 ${isRTL ? 'space-x-reverse' : ''}`}>
                                                {supplierDebts[supplier.id]?.balance > 0 && (
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedSupplierForCredit(supplier.id);
                                                            setActiveTab('credit');
                                                        }} 
                                                        className="text-amber-600 hover:text-amber-900 bg-amber-50 px-2 py-1.5 rounded-md border border-amber-100 flex items-center gap-1 text-[10px] font-bold uppercase transition-all"
                                                        title={language === 'fr' ? 'Voir le crédit' : 'View Credit'}
                                                    >
                                                        <ArrowUpRight size={14} />
                                                        {language === 'fr' ? 'Crédit' : 'Credit'}
                                                    </button>
                                                )}
                                                <button 
                                                    onClick={() => handleEditClick(supplier)} 
                                                    className="p-1.5 text-emerald-600 hover:bg-emerald-100 rounded-md transition-colors"
                                                    title={t('edit')}
                                                >
                                                    <Pencil size={18} />
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteClick(supplier.id)} 
                                                    className="p-1.5 text-red-600 hover:bg-red-100 rounded-md transition-colors"
                                                    title={t('delete')}
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                )})
                            ) : (
                                <tr>
                                     <td colSpan={6} className="text-center py-20 px-6">
                                        <div className="flex flex-col items-center justify-center">
                                            <Building2 className="h-16 w-16 text-slate-200 mb-4" strokeWidth={1.5} />
                                            <h3 className="text-lg font-bold text-slate-800">
                                                {searchTerm ? t('noFinancialData') : t('noSuppliers')}
                                            </h3>
                                            {!searchTerm && (
                                                <p className="text-sm text-slate-500 mt-1">
                                                    {t('firstSupplierPrompt')}
                                                </p>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination UI */}
                {totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-4 bg-white border-t border-neutral-200">
                        <div className="flex-1 flex justify-between sm:hidden">
                            <button
                                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                disabled={currentPage === 1}
                                className="relative inline-flex items-center px-4 py-2 text-sm font-medium rounded-md text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 disabled:opacity-50"
                            >
                                {isRTL ? 'التالي' : 'Précédent'}
                            </button>
                            <button
                                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                disabled={currentPage === totalPages}
                                className="relative ml-3 inline-flex items-center px-4 py-2 text-sm font-medium rounded-md text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 disabled:opacity-50"
                            >
                                {isRTL ? 'السابق' : 'Suivant'}
                            </button>
                        </div>
                        <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                            <div>
                                <p className="text-sm text-neutral-700">
                                    Affichage de <span className="font-bold">{startIndex + 1}</span> à <span className="font-bold">{Math.min(startIndex + itemsPerPage, filteredSuppliers.length)}</span> sur <span className="font-bold">{filteredSuppliers.length}</span> fournisseurs
                                </p>
                            </div>
                            <div>
                                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                        disabled={currentPage === 1}
                                        className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                    {getPageNumbers().map((page, i) => (
                                        <React.Fragment key={i}>
                                            {page === '...' ? (
                                                <span className="relative inline-flex items-center px-4 py-2 border border-neutral-300 bg-white text-sm font-medium text-neutral-400">
                                                    ...
                                                </span>
                                            ) : (
                                                <button
                                                    onClick={() => setCurrentPage(page as number)}
                                                    className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium transition-colors ${currentPage === page ? 'z-10 bg-emerald-50 border-emerald-500 text-emerald-600 font-bold' : 'bg-white border-neutral-300 text-neutral-500 hover:bg-neutral-50'}`}
                                                >
                                                    {page}
                                                </button>
                                            )}
                                        </React.Fragment>
                                    ))}
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                        disabled={currentPage === totalPages}
                                        className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50"
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </nav>
                            </div>
                        </div>
                    </div>
                )}
                </div>
                </>
            ) : (
                <div className="space-y-6">
                    {!selectedSupplierForCredit ? (
                        <div className="space-y-5">
                            {/* View Switcher + Action Bar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex p-1 bg-slate-100 rounded-xl w-fit">
                                    <button
                                        type="button"
                                        onClick={() => setCreditViewMode('invoices')}
                                        className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${
                                            creditViewMode === 'invoices'
                                                ? 'bg-white text-emerald-600 shadow-sm'
                                                : 'text-slate-500 hover:text-slate-700'
                                        }`}
                                    >
                                        <FileText size={14} />
                                        {language === 'fr' ? "État des Factures d'Achat" : 'Purchase Invoices Status'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCreditViewMode('suppliers')}
                                        className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${
                                            creditViewMode === 'suppliers'
                                                ? 'bg-white text-emerald-600 shadow-sm'
                                                : 'text-slate-500 hover:text-slate-700'
                                        }`}
                                    >
                                        <Building2 size={14} />
                                        {language === 'fr' ? 'Par Fournisseur' : 'By Supplier'}
                                    </button>
                                </div>

                                <div className="flex items-center gap-2">
                                    <div className="relative flex-1 sm:w-64">
                                        <Search className={`h-4 w-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isRTL ? 'right-3' : 'left-3'}`} />
                                        <input
                                            type="search"
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            placeholder={language === 'fr' ? 'Rechercher fournisseur, N°...' : 'Search supplier, ref...'}
                                            className={`w-full rounded-xl border-slate-200 bg-white text-xs h-10 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 ${isRTL ? 'pr-9' : 'pl-9'}`}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/purchases/invoices', { state: { openCreate: true } })}
                                        className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm shrink-0"
                                    >
                                        <Plus size={15} />
                                        <span className="hidden sm:inline">{t('newPurchaseInvoice')}</span>
                                    </button>
                                </div>
                            </div>

                            {creditViewMode === 'invoices' ? (
                                <div className="space-y-4">
                                    {/* Status Filters (matching regular invoices) */}
                                    <div className="flex flex-wrap gap-2">
                                        {([
                                            { id: 'all', label: language === 'fr' ? 'Toutes' : 'All', activeClass: 'bg-slate-900 text-white border-slate-900' },
                                            { id: 'pending', label: language === 'fr' ? 'En attente' : 'Pending', activeClass: 'bg-yellow-500 text-white border-yellow-500' },
                                            { id: 'partial', label: language === 'fr' ? 'Partiellement payées' : 'Partial', activeClass: 'bg-blue-600 text-white border-blue-600' },
                                            { id: 'overdue', label: language === 'fr' ? 'En retard' : 'Overdue', activeClass: 'bg-red-600 text-white border-red-600' },
                                            { id: 'paid', label: language === 'fr' ? 'Payées' : 'Paid', activeClass: 'bg-green-600 text-white border-green-600' },
                                        ] as const).map(f => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setInvoiceStatusFilter(f.id)}
                                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                                    invoiceStatusFilter === f.id
                                                        ? `${f.activeClass} shadow-sm`
                                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                }`}
                                            >
                                                {f.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
                                        {/* Desktop Table */}
                                        <div className="hidden md:block overflow-x-auto">
                                            <table className="min-w-full divide-y divide-slate-200">
                                                <thead className="bg-slate-50">
                                                    <tr>
                                                        <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Document</th>
                                                        <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{t('supplier')}</th>
                                                        <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{t('dueDate')}</th>
                                                        <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{t('paymentMethod')}</th>
                                                        <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Montant / Payé</th>
                                                        <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Reste</th>
                                                        <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{t('status')}</th>
                                                        <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">{t('actions')}</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 bg-white">
                                                    {filteredCreditDocuments.length > 0 ? (
                                                        filteredCreditDocuments.map(doc => {
                                                            const info = getPurchaseStatusInfo(doc, language);
                                                            const isInv = isPurchaseInvoice(doc);
                                                            const method = doc.paymentMethod || doc.lineItems?.[0]?.paymentMethod;
                                                            const details = doc.paymentDetails || doc.lineItems?.[0]?.paymentDetails || [];
                                                            const ref = doc.reference || doc.lineItems?.[0]?.reference;
                                                            const pct = info.total > 0 ? Math.min(100, Math.round((info.paid / info.total) * 100)) : 0;

                                                            return (
                                                                <tr key={doc.id} className="hover:bg-emerald-50/40 transition-colors">
                                                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${isInv ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                                {isInv ? "Facture d'Achat" : 'BC'}
                                                                            </span>
                                                                            <span className="text-sm font-bold text-slate-900 font-mono">{doc.documentId || doc.id}</span>
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                                                            {doc.date ? new Date(doc.date).toLocaleDateString('fr-FR') : ''}
                                                                            {ref ? ` • Réf: ${ref}` : ''}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSelectedSupplierForCredit(doc.supplierId)}
                                                                            className="text-sm font-semibold text-slate-800 hover:text-emerald-600 transition-colors text-left"
                                                                        >
                                                                            {doc.supplierName}
                                                                        </button>
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                                                                        {info.dueDate ? (
                                                                            <div className={`flex items-center gap-1 font-semibold ${info.isOverdue ? 'text-red-600' : 'text-slate-600'}`}>
                                                                                <Calendar size={12} />
                                                                                {new Date(info.dueDate).toLocaleDateString('fr-FR')}
                                                                                {info.isOverdue && (
                                                                                    <span className="text-[10px] bg-red-50 px-1.5 py-0.5 rounded text-red-600 font-bold">
                                                                                        +{info.overdueDays}j
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        ) : (
                                                                            <span className="text-slate-400">-</span>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-5 py-3.5 text-xs">
                                                                        {method ? (
                                                                            <div className="space-y-0.5">
                                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                                                                                    <CreditCard size={11} /> {method}
                                                                                </span>
                                                                                {details.length > 0 && (
                                                                                    <div className="text-[10px] text-slate-500 max-w-[160px] truncate" title={details.map(d => [d.method, d.number ? `N°${d.number}` : '', d.bankName || ''].filter(Boolean).join(' ')).join(' • ')}>
                                                                                        {details.length > 1
                                                                                            ? `${details.length} règlements`
                                                                                            : [details[0].number ? `N°${details[0].number}` : '', details[0].bankName].filter(Boolean).join(' - ')}
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        ) : <span className="text-slate-400">-</span>}
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                                                        <div className="text-sm font-bold text-slate-900 font-mono">
                                                                            {info.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                                        </div>
                                                                        <div className="text-[11px] font-semibold text-emerald-600 font-mono">
                                                                            Payé: {info.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                                        </div>
                                                                        <div className="w-24 ml-auto h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                                                                            <div className={`h-full rounded-full ${info.state === 'paid' ? 'bg-green-500' : info.state === 'overdue' ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} />
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                                                        <span className={`text-sm font-black font-mono ${info.remaining > 0.01 ? (info.isOverdue ? 'text-red-600' : 'text-amber-600') : 'text-emerald-600'}`}>
                                                                            {info.remaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${info.color}`}>
                                                                            {info.label}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                                                        {info.remaining > 0.01 ? (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => openPaymentModalForOrder(doc)}
                                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm transition-all"
                                                                            >
                                                                                <CreditCard size={13} />
                                                                                {language === 'fr' ? 'Régler' : 'Pay'}
                                                                            </button>
                                                                        ) : (
                                                                            <span className="inline-flex items-center gap-1 text-xs font-bold text-green-600">
                                                                                <CheckCircle2 size={14} /> Soldée
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })
                                                    ) : (
                                                        <tr>
                                                            <td colSpan={8} className="text-center py-16 px-4">
                                                                <FileText className="h-12 w-12 text-slate-200 mx-auto mb-3" />
                                                                <h3 className="text-base font-bold text-slate-800">
                                                                    {language === 'fr' ? "Aucune facture d'achat dans cette catégorie" : 'No purchase invoices in this category'}
                                                                </h3>
                                                                <p className="text-xs text-slate-500 mt-1">
                                                                    {language === 'fr' ? "Ajoutez une facture d'achat pour suivre son état de paiement et son échéance ici." : 'Add a purchase invoice to track its payment status and due date here.'}
                                                                </p>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Cards */}
                                        <div className="md:hidden divide-y divide-slate-100">
                                            {filteredCreditDocuments.length > 0 ? (
                                                filteredCreditDocuments.map(doc => {
                                                    const info = getPurchaseStatusInfo(doc, language);
                                                    const isInv = isPurchaseInvoice(doc);
                                                    const method = doc.paymentMethod || doc.lineItems?.[0]?.paymentMethod;
                                                    return (
                                                        <div key={doc.id} className="p-4 space-y-3">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div>
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isInv ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                            {isInv ? "Facture d'Achat" : 'BC'}
                                                                        </span>
                                                                        <span className="text-xs font-black font-mono text-slate-900">{doc.documentId || doc.id}</span>
                                                                    </div>
                                                                    <p className="text-sm font-bold text-slate-800 mt-1">{doc.supplierName}</p>
                                                                </div>
                                                                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${info.color}`}>
                                                                    {info.label}
                                                                </span>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                                                                <div>
                                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t('dueDate')}</span>
                                                                    <span className={`font-bold ${info.isOverdue ? 'text-red-600' : 'text-slate-700'}`}>
                                                                        {info.dueDate ? new Date(info.dueDate).toLocaleDateString('fr-FR') : '-'}
                                                                    </span>
                                                                </div>
                                                                <div className="text-right">
                                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t('paymentMethod')}</span>
                                                                    <span className="font-bold text-slate-700">{method || '-'}</span>
                                                                </div>
                                                                <div>
                                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Total / Payé</span>
                                                                    <span className="font-bold font-mono text-slate-900">{info.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}</span>
                                                                    <span className="text-emerald-600 font-mono text-[10px] block">Payé: {info.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}</span>
                                                                </div>
                                                                <div className="text-right">
                                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Reste</span>
                                                                    <span className={`font-black font-mono ${info.remaining > 0.01 ? 'text-red-600' : 'text-emerald-600'}`}>
                                                                        {info.remaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            {info.remaining > 0.01 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openPaymentModalForOrder(doc)}
                                                                    className="w-full h-10 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                                                                >
                                                                    <CreditCard size={14} /> {language === 'fr' ? 'Enregistrer un paiement' : 'Record Payment'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                            ) : (
                                                <div className="text-center py-12 px-4 text-sm text-slate-500">
                                                    {language === 'fr' ? "Aucune facture d'achat trouvée" : 'No purchase invoices found'}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Supplier Credit Filters */}
                                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
                                        {([
                                            { id: 'all', label: language === 'fr' ? 'Tous' : 'All', active: 'bg-slate-900 text-white border-slate-900' },
                                            { id: 'overdue', label: language === 'fr' ? 'En retard' : 'Overdue', active: 'bg-red-600 text-white border-red-600' },
                                            { id: 'unpaid', label: language === 'fr' ? 'Non payés' : 'Unpaid', active: 'bg-yellow-500 text-white border-yellow-500' },
                                            { id: 'partial', label: language === 'fr' ? 'Partiels (Avances)' : 'Partials', active: 'bg-blue-600 text-white border-blue-600' },
                                            { id: 'paid', label: language === 'fr' ? 'Soldés' : 'Settled', active: 'bg-green-600 text-white border-green-600' },
                                        ] as const).map(f => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setCreditFilter(f.id)}
                                                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all ${creditFilter === f.id ? `${f.active} shadow-md` : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                                            >
                                                {f.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {filteredSupplierDebts.map(supplier => {
                                            const debt = supplierDebts[supplier.id];
                                            const supplierName = supplier.company || supplier.name;
                                            const badgeClass = debt.status === 'paid'
                                                ? 'bg-green-100 text-green-700'
                                                : debt.status === 'overdue'
                                                    ? 'bg-red-100 text-red-700'
                                                    : debt.status === 'partial'
                                                        ? 'bg-blue-100 text-blue-700'
                                                        : 'bg-yellow-100 text-yellow-700';
                                            const badgeText = debt.status === 'paid'
                                                ? 'Soldé'
                                                : debt.status === 'overdue'
                                                    ? 'En retard'
                                                    : debt.status === 'partial'
                                                        ? 'Partiel'
                                                        : 'En attente';

                                            return (
                                                <button
                                                    key={supplier.id}
                                                    type="button"
                                                    onClick={() => setSelectedSupplierForCredit(supplier.id)}
                                                    className="bg-white rounded-2xl border border-slate-200 p-5 text-left hover:border-emerald-500 transition-all hover:shadow-md group relative overflow-hidden"
                                                >
                                                    <div className="absolute top-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <ArrowUpRight size={20} className="text-emerald-500" />
                                                    </div>
                                                    <div className="flex items-center gap-3 mb-4">
                                                        <div className={`p-2 rounded-lg ${supplier.type === 'Entreprise' ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                            {supplier.type === 'Entreprise' ? <Building2 size={24} /> : <User size={24} />}
                                                        </div>
                                                        <div className="overflow-hidden">
                                                            <h4 className="font-bold text-slate-900 truncate">{supplierName}</h4>
                                                            <p className="text-[10px] text-slate-400 font-mono italic">{supplier.supplierCode}</p>
                                                        </div>
                                                    </div>
                                                    <div className="space-y-1">
                                                        <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                                            <span>{language === 'fr' ? 'Solde à régler' : 'Balance'}</span>
                                                            <span className={`px-2 py-0.5 rounded-full ${badgeClass}`}>
                                                                {badgeText}
                                                            </span>
                                                        </div>
                                                        <p className="text-2xl font-black text-slate-900 leading-none font-mono">
                                                            {debt.balance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} <span className="text-sm font-bold text-slate-400 uppercase tracking-tighter ml-1">{currencyCode}</span>
                                                        </p>
                                                        <p className="text-[11px] text-emerald-600 font-semibold font-mono">
                                                            Payé: {debt.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} / {debt.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                        </p>
                                                    </div>
                                                    <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-tight">
                                                        <span>
                                                            {debt.invoiceCount > 0 ? `${debt.invoiceCount} Facture(s)` : ''}
                                                            {debt.invoiceCount > 0 && (debt.count - debt.invoiceCount) > 0 ? ' • ' : ''}
                                                            {(debt.count - debt.invoiceCount) > 0 ? `${debt.count - debt.invoiceCount} BC` : ''}
                                                        </span>
                                                        <span className="text-emerald-600 group-hover:translate-x-1 transition-transform">{language === 'fr' ? 'Voir les factures' : 'View Invoices'} →</span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {filteredSupplierDebts.length === 0 && (
                                        <div className="text-center py-20 bg-white rounded-3xl border border-slate-100 shadow-sm">
                                            <div className="w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 mx-auto mb-4">
                                                <CheckCircle2 size={40} />
                                            </div>
                                            <h3 className="text-lg font-bold text-slate-800">
                                                {searchTerm ? (language === 'fr' ? 'Aucun résultat trouvé' : 'No results found') : (language === 'fr' ? 'Aucune dette en cours' : 'No outstanding debts')}
                                            </h3>
                                            <p className="text-sm text-slate-500 mt-2 max-w-xs mx-auto">
                                                {searchTerm ? (language === 'fr' ? 'Essayez avec un autre nom de fournisseur.' : 'Try with another supplier name.') : (language === 'fr' ? 'Toutes vos factures fournisseurs sont réglées. Bon travail !' : 'All your supplier invoices are settled. Good job!')}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {/* Detailed View for Selected Supplier */}
                            {(() => {
                                const supplier = suppliers.find(s => s.id === selectedSupplierForCredit);
                                if (!supplier) return null;

                                const debt = supplierDebts[supplier.id] || { total: 0, paid: 0, balance: 0, overdue: 0, count: 0, invoiceCount: 0, status: 'paid', hasUnpaid: false, hasPartial: false, hasOverdue: false };
                                const supplierName = supplier.company || supplier.name;
                                const supplierDocs = activePurchaseDocs.filter(po => po.supplierId === supplier.id);
                                const filteredSupplierDocs = supplierDocs.filter(doc => {
                                    if (supplierDocFilter === 'all') return true;
                                    return getPurchaseStatusInfo(doc, language).state === supplierDocFilter;
                                });

                                return (
                                    <div className="space-y-6">
                                        {/* Back Button & Header */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                            <button
                                                type="button"
                                                onClick={() => { setSelectedSupplierForCredit(null); setSupplierDocFilter('all'); }}
                                                className="flex items-center gap-2 text-slate-500 hover:text-slate-900 font-bold text-sm transition-colors group"
                                            >
                                                <ChevronLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
                                                {language === 'fr' ? 'Retour vers la liste' : 'Back to list'}
                                            </button>

                                            <div className="flex items-center gap-4">
                                                <div className={`p-2 rounded-xl ${supplier.type === 'Entreprise' ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                    {supplier.type === 'Entreprise' ? <Building2 size={24} /> : <User size={24} />}
                                                </div>
                                                <div>
                                                    <h3 className="text-xl font-black text-slate-900">{supplierName}</h3>
                                                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">{t('supplier')}: {supplier.supplierCode}</p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                            {/* Supplier Invoices & Orders List Column */}
                                            <div className="lg:col-span-2 space-y-4">
                                                <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                                                    <div className="p-5 border-b border-slate-100 space-y-3">
                                                        <div className="flex items-center justify-between">
                                                            <h4 className="font-bold text-slate-900 flex items-center gap-2">
                                                                <FileText size={18} className="text-emerald-600" />
                                                                {language === 'fr' ? "État des Factures d'Achat & Commandes" : 'Purchase Invoices & Orders Status'}
                                                            </h4>
                                                            <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-bold uppercase tracking-wider">
                                                                {filteredSupplierDocs.length} Doc(s)
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {([
                                                                { id: 'all', label: 'Toutes' },
                                                                { id: 'pending', label: 'En attente' },
                                                                { id: 'partial', label: 'Partielles' },
                                                                { id: 'overdue', label: 'En retard' },
                                                                { id: 'paid', label: 'Payées' },
                                                            ] as const).map(f => (
                                                                <button
                                                                    key={f.id}
                                                                    type="button"
                                                                    onClick={() => setSupplierDocFilter(f.id)}
                                                                    className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                                                                        supplierDocFilter === f.id
                                                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                                    }`}
                                                                >
                                                                    {f.label}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                                                        {filteredSupplierDocs.length > 0 ? (
                                                            filteredSupplierDocs.map(order => {
                                                                const info = getPurchaseStatusInfo(order, language);
                                                                const isInv = isPurchaseInvoice(order);
                                                                const method = order.paymentMethod || order.lineItems?.[0]?.paymentMethod;
                                                                const details = order.paymentDetails || order.lineItems?.[0]?.paymentDetails || [];
                                                                const ref = order.reference || order.lineItems?.[0]?.reference;
                                                                const pct = info.total > 0 ? Math.min(100, Math.round((info.paid / info.total) * 100)) : 0;

                                                                return (
                                                                    <div key={order.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-3">
                                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                            <div className="flex items-start gap-3">
                                                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${info.state === 'paid' ? 'bg-green-100 text-green-600' : info.isOverdue ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                                                    {isInv ? <FileText size={20} /> : <Landmark size={20} />}
                                                                                </div>
                                                                                <div>
                                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${isInv ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                                            {isInv ? "Facture d'Achat" : 'BC'}
                                                                                        </span>
                                                                                        <p className="text-sm font-bold text-slate-900 font-mono">#{order.documentId || 'N/A'}</p>
                                                                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${info.color}`}>
                                                                                            {info.label}
                                                                                        </span>
                                                                                    </div>
                                                                                    {ref && (
                                                                                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">Réf. fournisseur: {ref}</p>
                                                                                    )}
                                                                                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px]">
                                                                                        {order.date && (
                                                                                            <span className="text-slate-500 font-medium">
                                                                                                Date: {new Date(order.date).toLocaleDateString('fr-FR')}
                                                                                            </span>
                                                                                        )}
                                                                                        {info.dueDate && (
                                                                                            <span className={`font-bold flex items-center gap-1 ${info.isOverdue ? 'text-red-600' : 'text-slate-600'}`}>
                                                                                                <Calendar size={11} />
                                                                                                Échéance: {new Date(info.dueDate).toLocaleDateString('fr-FR')}
                                                                                                {info.isOverdue && ` (+${info.overdueDays}j)`}
                                                                                            </span>
                                                                                        )}
                                                                                        {method && (
                                                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                                                                                                <CreditCard size={10} /> {method}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                    {details.length > 0 && (
                                                                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                                                                            {details.map((d, i) => (
                                                                                                <span key={d.id || i} className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded-md font-medium">
                                                                                                    {d.method}
                                                                                                    {d.number ? ` N°${d.number}` : ''}
                                                                                                    {d.bankName ? ` (${d.bankName})` : ''}
                                                                                                    {d.amount ? ` • ${Number(d.amount).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} ${currencyCode}` : ''}
                                                                                                    {d.dueDate ? ` • ${new Date(d.dueDate).toLocaleDateString('fr-FR')}` : ''}
                                                                                                </span>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            </div>

                                                                            <div className="flex items-center gap-4 justify-between sm:justify-end shrink-0">
                                                                                <div className="text-right">
                                                                                    <p className="text-[10px] font-bold text-slate-400 uppercase">
                                                                                        Total: <span className="text-slate-700 font-mono">{info.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}</span>
                                                                                    </p>
                                                                                    <p className="text-[10px] font-bold text-emerald-600 font-mono">
                                                                                        Payé: {info.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                                                    </p>
                                                                                    <p className={`text-base font-black font-mono ${info.remaining > 0.01 ? (info.isOverdue ? 'text-red-600' : 'text-slate-900') : 'text-green-600'}`}>
                                                                                        {info.remaining > 0.01 ? `Reste: ${info.remaining.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}` : 'Soldée'} <span className="text-[10px]">{info.remaining > 0.01 ? currencyCode : ''}</span>
                                                                                    </p>
                                                                                </div>
                                                                                {info.remaining > 0.01 && (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={(e) => {
                                                                                            e.preventDefault();
                                                                                            e.stopPropagation();
                                                                                            openPaymentModalForOrder(order);
                                                                                        }}
                                                                                        className="h-10 px-4 bg-emerald-600 text-white rounded-xl font-bold text-xs hover:bg-emerald-700 transition-all shadow-sm flex items-center gap-1.5 shrink-0"
                                                                                    >
                                                                                        <CheckCircle2 size={15} />
                                                                                        {language === 'fr' ? 'Régler' : 'Settle'}
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                                            <div className={`h-full rounded-full transition-all ${info.state === 'paid' ? 'bg-green-500' : info.state === 'overdue' ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} />
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })
                                                        ) : (
                                                            <div className="text-center py-12 text-sm text-slate-500">
                                                                {language === 'fr' ? 'Aucun document dans ce filtre.' : 'No documents matching this filter.'}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Summary Column */}
                                            <div className="space-y-4">
                                                <div className="bg-emerald-900 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden text-left">
                                                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                                                    <p className="text-xs font-bold text-emerald-300 uppercase tracking-widest relative z-10">{language === 'fr' ? 'Dette Totale' : 'Total Balance'}</p>
                                                    <h3 className="text-4xl font-black mt-2 relative z-10 leading-none font-mono">
                                                        {debt.balance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                                        <span className="text-lg font-bold text-emerald-400 ml-1">{currencyCode}</span>
                                                    </h3>

                                                    <div className="mt-8 space-y-3 relative z-10">
                                                        <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-tight">
                                                            <span className="text-emerald-300">{language === 'fr' ? 'Total Facturé / Commandé' : 'Total Billed'}</span>
                                                            <span className="text-white bg-white/10 px-2 py-0.5 rounded-lg font-mono">{debt.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-tight">
                                                            <span className="text-emerald-300">{language === 'fr' ? 'Total Réglé' : 'Total Paid'}</span>
                                                            <span className="text-emerald-300 bg-white/10 px-2 py-0.5 rounded-lg font-mono">{debt.paid.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                                                        </div>
                                                        {debt.overdue > 0.01 && (
                                                            <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-tight">
                                                                <span className="text-red-300">{language === 'fr' ? 'En Retard' : 'Overdue'}</span>
                                                                <span className="text-red-300 bg-red-500/20 px-2 py-0.5 rounded-lg font-mono">{debt.overdue.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </div>
            )}
            {/* Multi-line Payment Modal */}
            {paymentModalOrder && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    {language === 'fr' ? 'Enregistrer un paiement fournisseur' : 'Record Supplier Payment'}
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {isPurchaseInvoice(paymentModalOrder) ? "Facture d'Achat" : 'BC'} #{paymentModalOrder.documentId || paymentModalOrder.id} • {paymentModalOrder.supplierName}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPaymentModalOrder(null)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-all"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleConfirmSupplierPayment} className="p-5 overflow-y-auto space-y-4">
                            <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100 text-center">
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Total</p>
                                    <p className="text-sm font-black text-slate-900 font-mono">
                                        {(paymentModalOrder.totalAmount || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Déjà payé</p>
                                    <p className="text-sm font-black text-emerald-600 font-mono">
                                        {(paymentModalOrder.amountPaid || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-slate-400">Reste à payer</p>
                                    <p className="text-sm font-black text-red-600 font-mono">
                                        {Math.max(0, (paymentModalOrder.totalAmount || 0) - (paymentModalOrder.amountPaid || 0)).toLocaleString('fr-FR', { minimumFractionDigits: 2 })}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                        {language === 'fr' ? 'Mode(s) de règlement' : 'Payment Method(s)'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setPaymentLines(prev => [...prev, {
                                            id: `spay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
                                            <span className="text-xs font-bold text-slate-600">Règlement #{idx + 1}</span>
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
                                                    onChange={(e) => setPaymentLines(prev => prev.map(l => l.id === line.id ? { ...l, method: e.target.value as SupplierPaymentLineInput['method'] } : l))}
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
                                                        {line.method === 'Effet' ? "N° d'effet" : line.method === 'Chèque' ? 'N° de chèque' : 'Référence'}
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
                                    {paymentLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                </span>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setPaymentModalOrder(null)}
                                    className="flex-1 h-12 bg-slate-100 text-slate-600 rounded-2xl font-bold text-sm hover:bg-slate-200 transition-all"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingPayment || paymentLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0) <= 0}
                                    className="flex-1 h-12 bg-emerald-600 text-white rounded-2xl font-black text-sm hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200 flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {isSavingPayment && <Loader2 size={16} className="animate-spin" />}
                                    <CheckCircle2 size={18} />
                                    {language === 'fr' ? 'Valider le paiement' : 'Confirm Payment'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Suppliers;
