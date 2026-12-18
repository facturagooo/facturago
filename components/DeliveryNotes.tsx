
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from './Header';
import { Truck, FileText, Plus, Pencil, Download, Trash2, CheckCircle, AlertCircle, Clock, Loader2, FileCheck, MoreVertical, Printer, ChevronLeft, ChevronRight, Search, MessageSquare, Layers, X } from 'lucide-react';
import { DeliveryNote, Invoice, Client, Product, CompanySettings, Payment } from '../types';
import CreateDeliveryNoteModal from './CreateDeliveryNoteModal';
import ConfirmationModal from './ConfirmationModal';
import DeliveryNoteOptionModal from './DeliveryNoteOptionModal';
import { generatePDF, printDocument } from '../services/pdfService';
import { useLanguage } from '../contexts/LanguageContext';
import { shareDocument } from '../services/shareService';
import DocumentPreviewModal from './DocumentPreviewModal';
import { extractDocumentYear, groupItemsByYear } from '../utils/yearHelper';
import { YearFolderGrid, YearFolderHeaderBar } from './YearFolderView';

interface DeliveryNotesProps {
    deliveryNotes: DeliveryNote[];
    invoices: Invoice[];
    onAddPayment?: (payment: Omit<Payment, 'id'>) => void;
    onCreateDeliveryNote: (note: Omit<DeliveryNote, 'id'>) => void;
    onUpdateDeliveryNote: (note: DeliveryNote) => void;
    onDeleteDeliveryNote: (id: string) => void;
    onCreateInvoice?: (deliveryNoteId: string | string[]) => Promise<void> | void;
    clients?: Client[];
    products?: Product[];
    companySettings?: CompanySettings | null;
    generateDocumentId?: (targetYear?: number) => string;
}

const DeliveryNotes: React.FC<DeliveryNotesProps> = ({ 
    deliveryNotes, 
    invoices, 
    onAddPayment,
    onCreateDeliveryNote, 
    onUpdateDeliveryNote, 
    onDeleteDeliveryNote, 
    onCreateInvoice, 
    clients = [], 
    products = [],
    companySettings,
    generateDocumentId
}) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { t, isRTL, language } = useLanguage();
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [convertingId, setConvertingId] = useState<string | null>(null);
    const [isConvertingBatch, setIsConvertingBatch] = useState(false);
    const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const groupByYear = Boolean(companySettings?.groupDocumentsByYear);
    const [selectedYear, setSelectedYear] = useState<number | null>(null);

    useEffect(() => {
        if (!groupByYear) setSelectedYear(null);
    }, [groupByYear]);

    useEffect(() => {
        setSelectedNoteIds([]);
    }, [selectedYear]);

    useEffect(() => {
        if (location.state && (location.state as any).year) {
            setSelectedYear(Number((location.state as any).year));
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    // Responsive items per page
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const yearGroups = useMemo(
        () => groupItemsByYear(deliveryNotes, (n) => n.totalAmount || 0),
        [deliveryNotes]
    );
    const showFolderGrid = groupByYear && selectedYear === null && searchTerm.trim() === '';

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    const yearScopedNotes = useMemo(() => {
        if (groupByYear && selectedYear !== null) {
            return deliveryNotes.filter(n => extractDocumentYear(n) === selectedYear);
        }
        return deliveryNotes;
    }, [deliveryNotes, groupByYear, selectedYear]);

    const filteredNotes = yearScopedNotes.filter(note => {
        const term = searchTerm.toLowerCase();
        return (
            (note.documentId || note.id).toLowerCase().includes(term) ||
            (note.clientName || '').toLowerCase().includes(term) ||
            (note.invoiceId || '').toLowerCase().includes(term)
        );
    });
    const totalPages = Math.ceil(filteredNotes.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedNotes = filteredNotes.slice(startIndex, startIndex + itemsPerPage);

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

    useEffect(() => {
        setCurrentPage(1);
    }, [deliveryNotes.length, searchTerm, itemsPerPage, selectedYear]);
    
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [menuPosition, setMenuPosition] = useState<{top: number, left: number, transformOrigin: string} | null>(null);
    
    const [noteToEdit, setNoteToEdit] = useState<DeliveryNote | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [noteIdToDelete, setNoteIdToDelete] = useState<string | null>(null);
    const [isSharingDoc, setIsSharingDoc] = useState(false);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [selectedDocForPreview, setSelectedDocForPreview] = useState<any>(null);
    const [selectedRecipientForPreview, setSelectedRecipientForPreview] = useState<any>(null);

    const [isOptionModalOpen, setIsOptionModalOpen] = useState(false);
    const [selectedNoteForOutput, setSelectedNoteForOutput] = useState<DeliveryNote | null>(null);
    const [outputAction, setOutputAction] = useState<'print' | 'download'>('download');

    useEffect(() => {
        const handleClickOutside = () => setActiveMenuId(null);
        if(activeMenuId) {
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

    const handleCreateFromInvoice = (invoiceId: string) => {
        const invoice = invoices.find(i => i.id === invoiceId);
        if(invoice) {
            onCreateDeliveryNote({
                invoiceId: invoice.documentId || invoice.id,
                clientId: invoice.clientId,
                clientName: invoice.clientName,
                date: new Date().toISOString().split('T')[0],
                lineItems: invoice.lineItems,
                status: 'Livré', 
                subTotal: invoice.subTotal,
                vatAmount: invoice.vatAmount,
                totalAmount: invoice.amount,
                paymentAmount: invoice.amountPaid
            });
            setIsInvoiceModalOpen(false);
        }
    };

    const handleSaveManual = (noteData: Omit<DeliveryNote, 'id'>, id?: string) => {
        if (id) {
            onUpdateDeliveryNote({ ...noteData, id });
        } else {
            onCreateDeliveryNote(noteData);
        }
    };

    const handleEditClick = (note: DeliveryNote) => {
        setNoteToEdit(note);
        setIsCreateModalOpen(true);
        setActiveMenuId(null);
    };

    const handleDeleteClick = (id: string) => {
        setNoteIdToDelete(id);
        setIsDeleteModalOpen(true);
        setActiveMenuId(null);
    };

    const confirmDelete = () => {
        if (noteIdToDelete) {
            onDeleteDeliveryNote(noteIdToDelete);
            setIsDeleteModalOpen(false);
            setNoteIdToDelete(null);
        }
    };

    const handlePDFClick = (note: DeliveryNote) => {
        setSelectedNoteForOutput(note);
        setOutputAction('download');
        setIsOptionModalOpen(true);
        setActiveMenuId(null);
    };

    const handlePrintClick = (note: DeliveryNote) => {
        setSelectedNoteForOutput(note);
        setOutputAction('print');
        setIsOptionModalOpen(true);
        setActiveMenuId(null);
    };

    const handleOptionConfirm = async (showPrices: boolean) => {
        const note = selectedNoteForOutput;
        if (!note) return;
        setIsOptionModalOpen(false);
        try {
            const client = clients.find(c => c.id === note.clientId);
            if (outputAction === 'download') {
                setDownloadingId(note.id);
                await generatePDF('Bon de Livraison', note, companySettings || null, client, { showPrices });
            } else {
                printDocument('Bon de Livraison', note, companySettings || null, client, { showPrices });
            }
        } catch (error: any) {
            alert(error.message);
        } finally {
            setDownloadingId(null);
            setSelectedNoteForOutput(null);
        }
    };
    
    const openNewModal = () => {
        setNoteToEdit(null);
        setIsCreateModalOpen(true);
    };

    const toggleMenu = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (activeMenuId === id) {
            setActiveMenuId(null);
            setMenuPosition(null);
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const menuHeight = 300; 
            const menuWidth = 208; // w-52 is 13rem = 208px
            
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

            setActiveMenuId(id);
            setMenuPosition({ top, left: Math.max(10, left), transformOrigin });
        }
    };

    const handleConvertToInvoice = async (noteId: string) => {
        if(onCreateInvoice && !convertingId) {
            setConvertingId(noteId);
            try {
                await onCreateInvoice(noteId);
            } catch (error) {
                console.error("Erreur conversion", error);
            } finally {
                setConvertingId(null);
                setActiveMenuId(null);
            }
        }
    };

    const selectedNotes = useMemo(
        () => deliveryNotes.filter(n => selectedNoteIds.includes(n.id) && !n.invoiceId),
        [deliveryNotes, selectedNoteIds]
    );
    const selectedClientId = selectedNotes.length > 0 ? selectedNotes[0].clientId : null;
    const selectedClientName = selectedNotes.length > 0 ? selectedNotes[0].clientName : '';
    const selectedTotalTTC = useMemo(
        () => selectedNotes.reduce((sum, n) => sum + (n.totalAmount || 0), 0),
        [selectedNotes]
    );
    const sameClientUnbilledNotes = useMemo(
        () => selectedClientId ? filteredNotes.filter(n => !n.invoiceId && n.clientId === selectedClientId) : [],
        [filteredNotes, selectedClientId]
    );

    const toggleNoteSelection = (note: DeliveryNote) => {
        if (note.invoiceId) return;
        if (selectedClientId && note.clientId !== selectedClientId) return;
        setSelectedNoteIds(prev =>
            prev.includes(note.id) ? prev.filter(id => id !== note.id) : [...prev, note.id]
        );
    };

    const handleSelectAllForClient = () => {
        if (!selectedClientId) return;
        setSelectedNoteIds(sameClientUnbilledNotes.map(n => n.id));
    };

    const handleConvertSelectedToInvoice = async () => {
        if (!onCreateInvoice || selectedNotes.length === 0 || isConvertingBatch) return;
        setIsConvertingBatch(true);
        try {
            await onCreateInvoice(selectedNotes.map(n => n.id));
            setSelectedNoteIds([]);
        } catch (error) {
            console.error("Erreur conversion groupée", error);
        } finally {
            setIsConvertingBatch(false);
        }
    };

    const getStatusDisplay = (note: DeliveryNote) => {
        if (note.invoiceId && note.invoiceId.length > 0) {
            return { label: t('statusBilled'), color: 'bg-purple-100 text-purple-800', icon: FileText };
        }
        
        const total = note.totalAmount || 0;
        const paid = note.paymentAmount || 0;

        // If amount is 0 and not invoiced, show as Draft
        if (total === 0) {
            return { label: t('statusFree'), color: 'bg-slate-100 text-slate-600', icon: Clock };
        }

        if (paid >= total) {
            return { label: t('paid'), color: 'bg-green-100 text-green-800', icon: CheckCircle };
        } else if (paid > 0) {
            return { label: t('statusPartial'), color: 'bg-blue-100 text-blue-800', icon: Clock };
        } else {
            return { label: t('statusUnpaid'), color: 'bg-red-100 text-red-800', icon: AlertCircle };
        }
    };

    const activeNote = deliveryNotes.find(n => n.id === activeMenuId);
    const isConverting = activeNote ? convertingId === activeNote.id : false;
    const isDownloading = activeNote ? downloadingId === activeNote.id : false;

    return (
        <div>
            <Header title={t('deliveryNotes')}>
                 <div className={`flex gap-2 sm:gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <button 
                        onClick={() => setIsInvoiceModalOpen(true)}
                        className="inline-flex items-center gap-x-1 sm:gap-x-2 rounded-lg bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-semibold text-neutral-700 shadow-sm ring-1 ring-inset ring-neutral-300 hover:bg-neutral-50 transition-all"
                    >
                        <FileText className={`${isRTL ? 'ml-0.5' : '-ml-0.5'} h-4 w-4 sm:h-5 sm:w-5 text-neutral-500`} />
                        <span className="hidden xs:inline">{t('fromInvoice')}</span>
                        <span className="xs:hidden">{t('invoice')}</span>
                    </button>
                    <button 
                        onClick={openNewModal}
                        className="inline-flex items-center gap-x-1 sm:gap-x-2 rounded-lg bg-emerald-600 px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-all"
                    >
                        <Plus className={`${isRTL ? 'ml-0.5' : '-ml-0.5'} h-4 w-4 sm:h-5 sm:w-5`} />
                        <span className="hidden xs:inline">{t('newNote')}</span>
                        <span className="xs:hidden">{t('add')}</span>
                    </button>
                 </div>
            </Header>
            
            <CreateDeliveryNoteModal 
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onSave={handleSaveManual}
                clients={clients}
                products={products}
                invoices={invoices}
                noteToEdit={noteToEdit || undefined}
                companySettings={companySettings}
                generateDocumentId={generateDocumentId}
            />
            
            <ConfirmationModal 
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={confirmDelete}
            />

            {isPreviewModalOpen && selectedDocForPreview && (
                <DocumentPreviewModal
                    isOpen={isPreviewModalOpen}
                    onClose={() => {
                        setIsPreviewModalOpen(false);
                        setSelectedDocForPreview(null);
                        setSelectedRecipientForPreview(null);
                    }}
                    type="Bon de Livraison"
                    doc={selectedDocForPreview}
                    settings={companySettings}
                    recipient={selectedRecipientForPreview}
                />
            )}

            <DeliveryNoteOptionModal 
                isOpen={isOptionModalOpen}
                onClose={() => setIsOptionModalOpen(false)}
                onConfirm={handleOptionConfirm}
            />
            
            {isInvoiceModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
                        <h3 className="text-lg font-bold mb-4">{t('generateDeliveryNote')}</h3>
                        <p className="text-sm text-gray-500 mb-4">{language === 'es' ? 'Seleccione una factura para generar el albarán correspondiente.' : 'Sélectionnez une facture pour générer le BL correspondant.'}</p>
                        <div className="max-h-60 overflow-y-auto space-y-2">
                            {invoices.filter(inv => !deliveryNotes.some(dn => dn.invoiceId === inv.id || dn.invoiceId === inv.documentId)).map(invoice => (
                                <button 
                                    key={invoice.id} 
                                    onClick={() => handleCreateFromInvoice(invoice.id)}
                                    className={`w-full text-left p-3 rounded-lg border hover:bg-emerald-50 hover:border-emerald-500 transition-colors flex justify-between items-center ${isRTL ? 'flex-row-reverse text-right' : ''}`}
                                >
                                    <span className="truncate mr-2">#{invoice.documentId || invoice.id} - {invoice.clientName}</span>
                                    <span className="text-[10px] sm:text-xs bg-gray-100 px-2 py-1 rounded whitespace-nowrap">{new Date(invoice.date).toLocaleDateString()}</span>
                                </button>
                            ))}
                        </div>
                         <div className="flex justify-end gap-2 mt-4">
                            <button type="button" onClick={() => setIsInvoiceModalOpen(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">{t('close')}</button>
                        </div>
                    </div>
                </div>
            )}

            {showFolderGrid ? (
                <YearFolderGrid
                    groups={yearGroups}
                    onSelectYear={(yr) => setSelectedYear(yr)}
                    itemLabelPlural={t('deliveryNotes').toLowerCase()}
                    itemLabelSingular={t('deliveryNotes').toLowerCase()}
                    currencyCode={companySettings?.defaultCurrencyCode || 'MAD'}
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
                            documentCount={yearScopedNotes.length}
                            itemLabelPlural={t('deliveryNotes').toLowerCase()}
                            itemLabelSingular={t('deliveryNotes').toLowerCase()}
                            totalAmount={yearScopedNotes.reduce((acc, n) => acc + (n.totalAmount || 0), 0)}
                            currencyCode={companySettings?.defaultCurrencyCode || 'MAD'}
                        />
                    )}
                    {selectedNotes.length > 0 && (
                        <div className={`mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/90 backdrop-blur-sm p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200 ${isRTL ? 'sm:flex-row-reverse' : ''}`}>
                            <div className={`flex flex-wrap items-center gap-2 sm:gap-3 ${isRTL ? 'flex-row-reverse text-right' : ''}`}>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black shadow-xs">
                                    <Layers size={14} />
                                    {selectedNotes.length} BL sélectionné{selectedNotes.length > 1 ? 's' : ''}
                                </span>
                                <span className="text-sm font-bold text-slate-800">
                                    {selectedClientName}
                                </span>
                                <span className="text-xs font-bold text-emerald-700 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg">
                                    Total : {selectedTotalTTC.toLocaleString('fr-FR', { style: 'currency', currency: companySettings?.defaultCurrencyCode || 'MAD' })}
                                </span>
                                {sameClientUnbilledNotes.length > selectedNotes.length && (
                                    <button
                                        type="button"
                                        onClick={handleSelectAllForClient}
                                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                                    >
                                        + Sélectionner tous les BL de ce client ({sameClientUnbilledNotes.length})
                                    </button>
                                )}
                            </div>
                            <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                <button
                                    type="button"
                                    onClick={() => setSelectedNoteIds([])}
                                    disabled={isConvertingBatch}
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all"
                                >
                                    <X size={14} />
                                    Annuler
                                </button>
                                {onCreateInvoice && (
                                    <button
                                        type="button"
                                        onClick={handleConvertSelectedToInvoice}
                                        disabled={isConvertingBatch}
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50"
                                    >
                                        {isConvertingBatch ? (
                                            <Loader2 size={16} className="animate-spin" />
                                        ) : (
                                            <FileText size={16} />
                                        )}
                                        <span>{selectedNotes.length > 1 ? `Regrouper en 1 Facture (${selectedNotes.length})` : 'Convertir en Facture'}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="rounded-lg bg-white shadow-sm ring-1 ring-neutral-200 overflow-hidden">
                <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                     <div className="relative flex-1">
                        <div className="pointer-events-none absolute inset-y-0 flex items-center pl-3 rtl:right-0 rtl:pr-3">
                           <Search className="h-5 w-5 text-neutral-400" aria-hidden="true" />
                        </div>
                        <input
                           type="search"
                           placeholder={t('search')}
                           value={searchTerm}
                           onChange={(e) => setSearchTerm(e.target.value)}
                           className={`block w-full rounded-lg border-neutral-300 py-2 text-neutral-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 sm:text-sm ${isRTL ? 'pr-10' : 'pl-10'}`}
                        />
                    </div>
                    {selectedNotes.length === 0 && (
                        <p className="text-xs text-slate-500 whitespace-nowrap">
                            Astuce : cochez plusieurs BL d'un même client pour les facturer ensemble
                        </p>
                    )}
                </div>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                            <tr>
                                <th scope="col" className="w-10 px-4 py-3 text-center">
                                    {selectedClientId ? (
                                        <input
                                            type="checkbox"
                                            checked={sameClientUnbilledNotes.length > 0 && sameClientUnbilledNotes.every(n => selectedNoteIds.includes(n.id))}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    handleSelectAllForClient();
                                                } else {
                                                    setSelectedNoteIds([]);
                                                }
                                            }}
                                            title={`Tout sélectionner pour ${selectedClientName}`}
                                            className="h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                        />
                                    ) : (
                                        <span className="sr-only">Sélection</span>
                                    )}
                                </th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('deliveryNoteNumber')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('date')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('client')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('reference')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-left' : 'text-right'}`}>{t('amount')}</th>
                                <th scope="col" className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{t('status')}</th>
                                <th scope="col" className="relative px-6 py-3 text-right"><span className="sr-only">{t('actions')}</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 bg-white">
                            {paginatedNotes.length > 0 ? (
                                paginatedNotes.map((note) => {
                                    const statusInfo = getStatusDisplay(note);
                                    const StatusIcon = statusInfo.icon;
                                    const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
                                    const displayReference = note.invoiceId && !isUUID(note.invoiceId) ? `#${note.invoiceId}` : (note.invoiceId ? t('statusBilled') : t('statusManual'));
                                    const isSelected = selectedNoteIds.includes(note.id);
                                    const isDifferentClient = Boolean(selectedClientId && note.clientId !== selectedClientId);
                                    const isDisabled = Boolean(note.invoiceId) || isDifferentClient;

                                    return (
                                    <tr key={note.id} className={`transition-colors duration-200 ${isSelected ? 'bg-emerald-50/90' : 'hover:bg-emerald-50/60'}`}>
                                        <td className="w-10 px-4 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                disabled={isDisabled}
                                                onChange={() => toggleNoteSelection(note)}
                                                title={
                                                    note.invoiceId
                                                        ? 'Ce bon de livraison est déjà facturé'
                                                        : isDifferentClient
                                                            ? `Sélectionnez uniquement des BL de ${selectedClientName}`
                                                            : 'Sélectionner pour facturer'
                                                }
                                                className={`h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 ${isDisabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'}`}
                                            />
                                        </td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm font-medium text-emerald-600 ${isRTL ? 'text-right' : 'text-left'}`}>{note.documentId || note.id.slice(0, 8)}</td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>{new Date(note.date).toLocaleDateString()}</td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm font-medium text-neutral-900 ${isRTL ? 'text-right' : 'text-left'}`}>{note.clientName}</td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm text-neutral-500 ${isRTL ? 'text-right' : 'text-left'}`}>
                                            {displayReference}
                                        </td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm font-medium text-neutral-900 ${isRTL ? 'text-left' : 'text-right'}`}>
                                            {note.totalAmount ? note.totalAmount.toLocaleString('fr-FR', { style: 'currency', currency: companySettings?.defaultCurrencyCode || 'MAD' }) : '-'}
                                        </td>
                                        <td className={`whitespace-nowrap px-6 py-4 text-sm ${isRTL ? 'text-right' : 'text-left'}`}>
                                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusInfo.color}`}>
                                                <StatusIcon size={12} className={`${isRTL ? 'ml-1' : 'mr-1'}`} /> {statusInfo.label}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium relative">
                                            <button 
                                                onClick={(e) => toggleMenu(e, note.id)}
                                                className={`p-1.5 rounded-full transition-colors ${activeMenuId === note.id ? 'bg-neutral-200 text-neutral-800' : 'text-neutral-500 hover:bg-neutral-100'}`}
                                            >
                                                <MoreVertical size={20} />
                                            </button>
                                        </td>
                                    </tr>
                                )})
                            ) : (
                                <tr>
                                    <td colSpan={8} className="text-center py-20 px-6">
                                        <div className="flex flex-col items-center justify-center">
                                            <Truck className="h-12 w-12 text-slate-300 mb-4" />
                                            <h3 className="text-lg font-bold text-slate-800">{t('noDeliveryNotesFound')}</h3>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-neutral-200">
                    {paginatedNotes.length > 0 ? (
                        paginatedNotes.map((note) => {
                            const statusInfo = getStatusDisplay(note);
                            const StatusIcon = statusInfo.icon;
                            const isUUID = (str: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
                            const displayReference = note.invoiceId && !isUUID(note.invoiceId) ? `#${note.invoiceId}` : (note.invoiceId ? t('statusBilled') : t('statusManual'));
                            const isSelected = selectedNoteIds.includes(note.id);
                            const isDifferentClient = Boolean(selectedClientId && note.clientId !== selectedClientId);
                            const isDisabled = Boolean(note.invoiceId) || isDifferentClient;

                            return (
                                <div key={note.id} className={`p-4 transition-colors duration-200 ${isSelected ? 'bg-emerald-50/90' : 'hover:bg-emerald-50/60'}`}>
                                    <div className={`flex justify-between items-start mb-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                        <div className={`flex items-start gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                disabled={isDisabled}
                                                onChange={() => toggleNoteSelection(note)}
                                                className={`mt-0.5 h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 ${isDisabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'}`}
                                            />
                                            <div>
                                                <h4 className={`text-sm font-bold text-emerald-600 ${isRTL ? 'text-right' : 'text-left'}`}>
                                                    #{note.documentId || note.id.slice(0, 8)}
                                                </h4>
                                                <p className={`text-xs text-neutral-500 mt-0.5 ${isRTL ? 'text-right' : 'text-left'}`}>
                                                    {new Date(note.date).toLocaleDateString()}
                                                </p>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={(e) => toggleMenu(e, note.id)}
                                            className={`p-2 rounded-full transition-colors ${activeMenuId === note.id ? 'bg-neutral-200 text-neutral-800' : 'text-neutral-500 hover:bg-neutral-100'}`}
                                        >
                                            <MoreVertical size={20} />
                                        </button>
                                    </div>
                                    
                                    <div className={`mb-3 ${isRTL ? 'text-right' : 'text-left'}`}>
                                        <p className="text-sm font-medium text-neutral-900">{note.clientName}</p>
                                        <p className="text-xs text-neutral-500 mt-0.5">{t('reference')}: {displayReference}</p>
                                    </div>
                                    
                                    <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusInfo.color}`}>
                                            <StatusIcon size={12} className={`${isRTL ? 'ml-1' : 'mr-1'}`} /> {statusInfo.label}
                                        </span>
                                        <p className="text-sm font-bold text-neutral-900">
                                            {note.totalAmount ? note.totalAmount.toLocaleString('fr-FR', { style: 'currency', currency: companySettings?.defaultCurrencyCode || 'MAD' }) : '-'}
                                        </p>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="text-center py-12 px-6">
                            <Truck className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-slate-800">{t('noDeliveryNotesFound')}</h3>
                        </div>
                    )}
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
                                    Affichage de <span className="font-bold">{startIndex + 1}</span> à <span className="font-bold">{Math.min(startIndex + itemsPerPage, filteredNotes.length)}</span> sur <span className="font-bold">{filteredNotes.length}</span> bons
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
            )}

            {activeMenuId && activeNote && menuPosition && createPortal(
                <div 
                    className="absolute z-50 w-52 rounded-2xl bg-white shadow-xl border border-slate-100/80 p-1.5 focus:outline-none animate-in fade-in zoom-in-95 duration-100"
                    style={{ top: menuPosition.top, left: menuPosition.left, transformOrigin: menuPosition.transformOrigin }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex flex-col gap-0.5">
                        <button 
                            onClick={() => { handleEditClick(activeNote); setActiveMenuId(null); }} 
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group"
                        >
                            <Pencil size={16} className={`text-emerald-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('edit')}
                        </button>
                        
                        {!activeNote.invoiceId ? (
                            onCreateInvoice && (
                                <button 
                                    onClick={() => { handleConvertToInvoice(activeNote.id); setActiveMenuId(null); }} 
                                    disabled={isConverting}
                                    className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group disabled:opacity-50"
                                >
                                    {isConverting ? (
                                        <Loader2 size={16} className={`animate-spin text-purple-600 ${isRTL ? 'ml-3' : 'mr-3'}`} />
                                    ) : (
                                        <FileText size={16} className={`text-purple-600 ${isRTL ? 'ml-3' : 'mr-3'}`} />
                                    )}
                                    {t('convert')}
                                </button>
                            )
                        ) : (
                            <button 
                                onClick={() => { navigate('/sales/invoices'); setActiveMenuId(null); }} 
                                className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group"
                            >
                                <FileCheck size={16} className={`text-teal-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('view')} {t('invoices')}
                            </button>
                        )}
                        
                        <div className="border-t border-slate-100 my-1 mx-2"></div>

                        <button 
                            onClick={() => { handlePrintClick(activeNote); setActiveMenuId(null); }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group"
                        >
                            <Printer size={16} className={`text-neutral-500 group-hover:text-emerald-600 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('print')}
                        </button>

                        <button 
                            onClick={() => { handlePDFClick(activeNote); setActiveMenuId(null); }}
                            disabled={isDownloading}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group disabled:opacity-50"
                        >
                            {isDownloading ? <Loader2 size={16} className={`animate-spin ${isRTL ? 'ml-3' : 'mr-3'}`} /> : <Download size={16} className={`text-neutral-500 group-hover:text-emerald-600 ${isRTL ? 'ml-3' : 'mr-3'}`} />} {t('download')}
                        </button>
                        
                        <button 
                            onClick={async () => {
                                const client = clients.find(c => c.id === activeNote.clientId);
                                setSelectedDocForPreview(activeNote);
                                setSelectedRecipientForPreview(client);
                                setIsPreviewModalOpen(true);
                                setActiveMenuId(null);
                            }}
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-slate-700 rounded-xl hover:bg-slate-50 hover:text-emerald-600 transition-colors group"
                        >
                            <MessageSquare size={16} className={`text-emerald-500 ${isRTL ? 'ml-3' : 'mr-3'}`} /> {t('sendWhatsApp')}
                        </button>

                        <div className="border-t border-slate-100 my-1 mx-2"></div>

                        <button 
                            onClick={() => { handleDeleteClick(activeNote.id); setActiveMenuId(null); }} 
                            className="flex w-full items-center px-3 py-2.5 text-[13px] font-medium text-red-600 rounded-xl hover:bg-red-50 transition-colors group"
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

export default DeliveryNotes;
