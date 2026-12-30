import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Loader2, Package, Square, Ruler, Weight, Hash, Tag, Coins, Layers, Calculator, CreditCard, Calendar, FileText, CheckCircle2 } from 'lucide-react';
import { Supplier, Product, PurchaseOrder, LineItem, PurchaseOrderStatus, CompanySettings, PaymentDetailItem } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { parseDecimalInput, formatDecimalForInput } from '../services/currencyService';
import SearchableProductSelect from './SearchableProductSelect';
import { extractDocumentYear } from '../utils/yearHelper';

interface PaymentEntryForm {
    id: string;
    method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire';
    number: string;
    bankName: string;
    amount: string;
    dueDate: string;
    isExisting?: boolean;
}

interface CreatePurchaseInvoiceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (invoiceData: any, id?: string) => Promise<any> | void;
    suppliers: Supplier[];
    products: Product[];
    invoiceToEdit?: PurchaseOrder | null;
    companySettings?: CompanySettings | null;
    generateDocumentId?: (targetYear?: number) => string;
}

const CreatePurchaseInvoiceModal: React.FC<CreatePurchaseInvoiceModalProps> = ({
    isOpen,
    onClose,
    onSave,
    suppliers,
    products,
    invoiceToEdit,
    companySettings,
    generateDocumentId
}) => {
    const { t, isRTL, language } = useLanguage();
    const [isVisible, setIsVisible] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const isModeTTC = companySettings?.priceDisplayMode === 'TTC';
    const vatOptions = language === 'es' ? [21, 10, 4, 0] : [20, 14, 10, 7, 0];
    const currencyCode = companySettings?.defaultCurrencyCode || 'MAD';

    const [supplierId, setSupplierId] = useState('');
    const [documentId, setDocumentId] = useState('');
    const [isDocIdManuallyEdited, setIsDocIdManuallyEdited] = useState(false);
    const [reference, setReference] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [dueDate, setDueDate] = useState(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    const [subject, setSubject] = useState('');
    const [showSubjectField, setShowSubjectField] = useState(false);

    // Payment fields (mode de paiement + multi-check/effet + montant réglé)
    const [paymentMethod, setPaymentMethod] = useState<string>('Virement');
    const [paymentEntries, setPaymentEntries] = useState<PaymentEntryForm[]>([]);
    const [existingAmountPaid, setExistingAmountPaid] = useState<number>(0);
    const [newPaymentAmountInput, setNewPaymentAmountInput] = useState<string>('0');
    const [notes, setNotes] = useState('');

    // Line items & calculation mode
    const [calculationMode, setCalculationMode] = useState<'piece' | 'm2' | 'ml' | 'kg' | 'days'>('piece');
    const [lineItems, setLineItems] = useState<LineItem[]>([]);

    const [selectedProductId, setSelectedProductId] = useState('');
    const [selectedVariantId, setSelectedVariantId] = useState('');
    const [tempName, setTempName] = useState('');
    const [tempDesc, setTempDesc] = useState('');
    const [tempPrice, setTempPrice] = useState<string>('0');
    const [tempVat, setTempVat] = useState(companySettings?.defaultTva ?? 20);
    const [itemQuantity, setItemQuantity] = useState<string>('1');
    const [tempUnit, setTempUnit] = useState<string>('');
    const [tempDays, setTempDays] = useState<string>('1');
    const [tempLength, setTempLength] = useState<string>('1');
    const [tempHeight, setTempHeight] = useState<string>('1');
    const [tempWeight, setTempWeight] = useState<string>('1');
    const [tempProductCode, setTempProductCode] = useState('');

    const [isDiscountEnabled, setIsDiscountEnabled] = useState(false);
    const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
    const [discountValue, setDiscountValue] = useState<string>('');

    const stripHtml = (html?: string) => {
        if (!html) return '';
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        return (tempDiv.textContent || tempDiv.innerText || '').replace(/\u00a0/g, ' ').trim();
    };

    const createEmptyPaymentEntry = (method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire' = 'Chèque'): PaymentEntryForm => ({
        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        method,
        number: '',
        bankName: '',
        amount: '',
        dueDate: dueDate || new Date().toISOString().split('T')[0],
        isExisting: false
    });

    useEffect(() => {
        if (isOpen) {
            setTimeout(() => setIsVisible(true), 10);
            if (invoiceToEdit) {
                setSupplierId(invoiceToEdit.supplierId);
                setDocumentId(invoiceToEdit.documentId || '');
                setIsDocIdManuallyEdited(true);
                setReference(invoiceToEdit.reference || invoiceToEdit.lineItems?.[0]?.reference || '');
                setDate(invoiceToEdit.date || new Date().toISOString().split('T')[0]);
                setDueDate(invoiceToEdit.dueDate || invoiceToEdit.lineItems?.[0]?.dueDate || '');

                const initialSubject = invoiceToEdit.subject || invoiceToEdit.lineItems?.[0]?.subject || '';
                setSubject(initialSubject);
                setShowSubjectField(!!initialSubject);

                const initialMethod = invoiceToEdit.paymentMethod || invoiceToEdit.lineItems?.[0]?.paymentMethod || 'Virement';
                const savedDetails = invoiceToEdit.paymentDetails || invoiceToEdit.lineItems?.[0]?.paymentDetails || [];

                if (savedDetails.length > 0) {
                    const uniqueMethods = Array.from(new Set(savedDetails.map(d => d.method).filter(Boolean)));
                    if (uniqueMethods.length > 1) {
                        setPaymentMethod('Paiement multiple');
                    } else if (uniqueMethods[0] === 'Chèque' || uniqueMethods[0] === 'Effet') {
                        setPaymentMethod(uniqueMethods[0]);
                    } else {
                        setPaymentMethod(initialMethod.includes('/') ? 'Paiement multiple' : initialMethod);
                    }
                    setPaymentEntries(savedDetails.map((d, idx) => ({
                        id: d.id || `pe-existing-${idx}`,
                        method: (['Virement', 'Chèque', 'Effet', 'Espèces', 'Carte Bancaire'].includes(d.method) ? d.method : 'Chèque') as PaymentEntryForm['method'],
                        number: d.number || '',
                        bankName: d.bankName || '',
                        amount: d.amount ? formatDecimalForInput(d.amount, language) : '',
                        dueDate: d.dueDate || '',
                        isExisting: true
                    })));
                } else if (initialMethod === 'Chèque' || initialMethod === 'Effet') {
                    setPaymentMethod(initialMethod);
                    const chk = invoiceToEdit.checkNumber || invoiceToEdit.lineItems?.[0]?.checkNumber || '';
                    const bnk = invoiceToEdit.bankName || invoiceToEdit.lineItems?.[0]?.bankName || '';
                    setPaymentEntries([{
                        id: `pe-legacy-${Date.now()}`,
                        method: initialMethod,
                        number: chk,
                        bankName: bnk,
                        amount: invoiceToEdit.amountPaid > 0 ? formatDecimalForInput(invoiceToEdit.amountPaid, language) : '',
                        dueDate: invoiceToEdit.dueDate || '',
                        isExisting: invoiceToEdit.amountPaid > 0
                    }]);
                } else {
                    setPaymentMethod(initialMethod);
                    setPaymentEntries([]);
                }

                setExistingAmountPaid(Number(invoiceToEdit.amountPaid) || 0);
                setNewPaymentAmountInput('0');
                setNotes(invoiceToEdit.notes || invoiceToEdit.lineItems?.[0]?.notes || '');
                setCalculationMode(invoiceToEdit.lineItems?.[0]?.calculationMode || 'piece');

                const loadedItems = JSON.parse(JSON.stringify(invoiceToEdit.lineItems || []));
                setLineItems(loadedItems.map((li: any) => ({
                    ...li,
                    name: stripHtml(li.name),
                    description: stripHtml(li.description)
                })));

                setIsDiscountEnabled(!!invoiceToEdit.discountValue && invoiceToEdit.discountValue > 0);
                setDiscountType(invoiceToEdit.discountType || 'percentage');
                setDiscountValue(invoiceToEdit.discountValue ? formatDecimalForInput(invoiceToEdit.discountValue, language) : '');
            } else {
                const todayStr = new Date().toISOString().split('T')[0];
                const defaultDue = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                setSupplierId('');
                setIsDocIdManuallyEdited(false);
                setDocumentId(generateDocumentId ? generateDocumentId(extractDocumentYear({ date: todayStr })) : '');
                setReference('');
                setDate(todayStr);
                setDueDate(defaultDue);
                setSubject('');
                setShowSubjectField(false);
                setPaymentMethod('Virement');
                setPaymentEntries([]);
                setExistingAmountPaid(0);
                setNewPaymentAmountInput('0');
                setNotes('');
                setCalculationMode('piece');
                setLineItems([]);
                setTempVat(companySettings?.defaultTva ?? (language === 'es' ? 21 : 20));
                setIsDiscountEnabled(false);
                setDiscountType('percentage');
                setDiscountValue('');
            }
            resetItemForm();
        } else {
            setIsVisible(false);
        }
    }, [isOpen, invoiceToEdit, language]);

    const resetItemForm = () => {
        setSelectedProductId('');
        setSelectedVariantId('');
        setTempName('');
        setTempDesc('');
        setTempPrice('0');
        setTempVat(companySettings?.defaultTva ?? (language === 'es' ? 21 : 20));
        setItemQuantity('1');
        setTempUnit('');
        setTempDays('1');
        setTempLength('1');
        setTempHeight('1');
        setTempWeight('1');
        setTempProductCode('');
    };

    const handleClose = () => {
        setIsVisible(false);
        setTimeout(onClose, 200);
    };

    const handlePaymentMethodChange = (method: string) => {
        setPaymentMethod(method);
        if (method === 'Chèque' || method === 'Effet') {
            if (paymentEntries.length === 0) {
                setPaymentEntries([createEmptyPaymentEntry(method)]);
            } else {
                setPaymentEntries(prev => prev.map(e => e.isExisting ? e : { ...e, method }));
            }
        } else if (method === 'Paiement multiple') {
            if (paymentEntries.length === 0) {
                setPaymentEntries([createEmptyPaymentEntry('Chèque')]);
            }
        }
    };

    const addPaymentEntry = () => {
        const defaultMethod: PaymentEntryForm['method'] =
            paymentMethod === 'Effet' ? 'Effet' : 'Chèque';
        setPaymentEntries(prev => [...prev, createEmptyPaymentEntry(defaultMethod)]);
    };

    const updatePaymentEntry = (id: string, patch: Partial<PaymentEntryForm>) => {
        setPaymentEntries(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e));
    };

    const removePaymentEntry = (id: string) => {
        setPaymentEntries(prev => prev.filter(e => e.id !== id));
    };

    const isMultiEntryMode = paymentMethod === 'Chèque' || paymentMethod === 'Effet' || paymentMethod === 'Paiement multiple';

    // When entries have new amounts entered in multi-entry mode, sum them automatically
    const newEntriesSum = useMemo(() => {
        if (!isMultiEntryMode) return 0;
        return paymentEntries
            .filter(e => !e.isExisting)
            .reduce((sum, e) => sum + (parseDecimalInput(e.amount) || 0), 0);
    }, [isMultiEntryMode, paymentEntries]);

    const newPaymentAmount = useMemo(() => {
        if (isMultiEntryMode && newEntriesSum > 0) return newEntriesSum;
        return Math.max(0, parseDecimalInput(newPaymentAmountInput) || 0);
    }, [isMultiEntryMode, newEntriesSum, newPaymentAmountInput]);

    const updateLineItem = (id: string, updatedField: Partial<LineItem>) => {
        setLineItems(prev => prev.map(item => item.id === id ? { ...item, ...updatedField } : item));
    };

    const handleProductSelect = (productId: string) => {
        setSelectedProductId(productId);
        setSelectedVariantId('');

        if (productId) {
            const product = products.find(p => p.id === productId);
            if (product) {
                setTempName(stripHtml(product.description || product.name));
                setTempDesc(stripHtml(product.description || ''));
                const priceToDisplay = isModeTTC ? (product.purchasePrice * (1 + product.vat / 100)) : product.purchasePrice;
                setTempPrice(formatDecimalForInput(priceToDisplay, language));
                setTempVat(product.vat);
                setTempProductCode(product.productCode);
                setTempUnit(product.unitOfMeasure || '');
            }
        }
    };

    const handleVariantSelect = (variantId: string) => {
        setSelectedVariantId(variantId);

        if (variantId && selectedProductId) {
            const product = products.find(p => p.id === selectedProductId);
            const variant = product?.variants?.find(v => v.id === variantId);
            if (variant && product) {
                const baseName = stripHtml(product.description || product.name);
                setTempName(`${baseName} (${variant.attributeValue})`);

                if (variant.purchasePrice !== undefined && variant.purchasePrice > 0) {
                    const priceToDisplay = isModeTTC ? (variant.purchasePrice * (1 + product.vat / 100)) : variant.purchasePrice;
                    setTempPrice(formatDecimalForInput(priceToDisplay, language));
                }
            }
        }
    };

    const isKg = calculationMode === 'kg';
    const isDays = calculationMode === 'days';
    const hasSpecificMode = (mode: string) => lineItems.some(item => item.calculationMode === mode);
    const showLengthColumn = calculationMode === 'm2' || calculationMode === 'ml' || hasSpecificMode('m2') || hasSpecificMode('ml');
    const showHeightColumn = calculationMode === 'm2' || hasSpecificMode('m2');
    const showWeightColumn = calculationMode === 'kg' || hasSpecificMode('kg');
    const showDaysColumn = calculationMode === 'days' || hasSpecificMode('days');

    const getLineMultiplier = (item: LineItem) => {
        const mode = item.calculationMode || 'piece';
        if (mode === 'm2') return (item.length || 1) * (item.height || 1);
        if (mode === 'ml') return (item.length || 1);
        if (mode === 'kg') return (item.weight || 1);
        if (mode === 'days') return (item.days || 1);
        return 1;
    };

    const handleAddItem = () => {
        if (!tempName.trim()) return;
        const qty = parseDecimalInput(itemQuantity);
        const inputPrice = parseDecimalInput(tempPrice);
        const vatValue = typeof tempVat === 'number' ? tempVat : (companySettings?.defaultTva ?? 20);
        const price = isModeTTC ? (inputPrice / (1 + vatValue / 100)) : inputPrice;
        const length = showLengthColumn ? parseDecimalInput(tempLength) : 1;
        const height = showHeightColumn ? parseDecimalInput(tempHeight) : 1;
        const weight = isKg ? parseDecimalInput(tempWeight) : 1;
        const days = isDays ? parseDecimalInput(tempDays) : 1;

        const newItem: LineItem = {
            id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            productId: selectedProductId || null,
            variantId: selectedVariantId || undefined,
            productCode: tempProductCode || '',
            name: tempName.trim(),
            description: tempDesc || '',
            quantity: qty || 1,
            unit: tempUnit || '',
            calculationMode,
            length: length || 1,
            height: height || 1,
            weight: weight || 1,
            days: days || 1,
            unitPrice: price || 0,
            vat: vatValue
        };
        setLineItems(prev => [...prev, newItem]);
        resetItemForm();
    };

    const handleRemoveItem = (id: string) => {
        setLineItems(prev => prev.filter(item => item.id !== id));
    };

    const totals = useMemo(() => {
        const subTotal = lineItems.reduce((acc, item) => acc + (item.unitPrice * item.quantity * getLineMultiplier(item)), 0);

        let discountAmount = 0;
        const parsedDiscountValue = parseDecimalInput(discountValue);
        if (isDiscountEnabled && parsedDiscountValue > 0) {
            discountAmount = discountType === 'percentage'
                ? subTotal * (parsedDiscountValue / 100)
                : parsedDiscountValue;
        }

        const subTotalAfterDiscount = subTotal - discountAmount;
        const vatAmount = lineItems.reduce((acc, item) => {
            const itemTotalHT = item.unitPrice * item.quantity * getLineMultiplier(item);
            const itemDiscount = subTotal > 0 ? (itemTotalHT / subTotal) * discountAmount : 0;
            const itemBaseForVat = itemTotalHT - itemDiscount;
            return acc + (itemBaseForVat * (item.vat / 100));
        }, 0);

        const totalAmount = subTotalAfterDiscount + vatAmount;
        return { subTotal, vatAmount, totalAmount, discountAmount };
    }, [lineItems, isDiscountEnabled, discountType, discountValue]);

    const totalPaidPreview = existingAmountPaid + newPaymentAmount;
    const remainingAmount = Math.max(0, Number((totals.totalAmount - totalPaidPreview).toFixed(2)));

    const previewStatusBadge = useMemo(() => {
        if (totals.totalAmount > 0 && remainingAmount <= 0.01) {
            return { label: language === 'fr' ? 'Payée' : 'Paid', color: 'bg-green-100 text-green-700' };
        }
        if (dueDate && remainingAmount > 0.01) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const due = new Date(dueDate);
            due.setHours(0, 0, 0, 0);
            if (!isNaN(due.getTime()) && due < today) {
                return { label: language === 'fr' ? 'En retard' : 'Overdue', color: 'bg-red-100 text-red-700' };
            }
        }
        if (totalPaidPreview > 0.01) {
            return { label: language === 'fr' ? 'Partiellement payée' : 'Partially Paid', color: 'bg-blue-100 text-blue-700' };
        }
        return { label: language === 'fr' ? 'En attente' : 'Pending', color: 'bg-yellow-100 text-yellow-700' };
    }, [totals.totalAmount, remainingAmount, totalPaidPreview, dueDate, language]);

    const handleSave = async () => {
        if (!supplierId || lineItems.length === 0) return;
        const supplier = suppliers.find(s => s.id === supplierId);
        const fallbackName = language === 'es' ? 'Proveedor desconocido' : 'Fournisseur inconnu';
        const supplierNameDisplay = supplier ? (supplier.company || supplier.name) : fallbackName;

        const cleanedPaymentDetails: PaymentDetailItem[] = isMultiEntryMode
            ? paymentEntries
                .filter(entry => entry.number.trim() || entry.bankName.trim() || parseDecimalInput(entry.amount) > 0 || entry.dueDate)
                .map(entry => ({
                    id: entry.id,
                    method: entry.method,
                    number: entry.number.trim() || undefined,
                    bankName: entry.bankName.trim() || undefined,
                    amount: parseDecimalInput(entry.amount) > 0 ? parseDecimalInput(entry.amount) : undefined,
                    dueDate: entry.dueDate || undefined
                }))
            : [];

        const uniqueMethods = Array.from(new Set(cleanedPaymentDetails.map(e => e.method).filter(Boolean)));
        const resolvedPaymentMethod = uniqueMethods.length > 1
            ? uniqueMethods.join(' / ')
            : (uniqueMethods.length === 1
                ? uniqueMethods[0]
                : (paymentMethod === 'Paiement multiple' ? undefined : (paymentMethod || undefined)));

        const resolvedCheckNumber = isMultiEntryMode
            ? (cleanedPaymentDetails.map(e => e.number).filter(Boolean).join(', ') || undefined)
            : undefined;
        const resolvedBankName = isMultiEntryMode
            ? (Array.from(new Set(cleanedPaymentDetails.map(e => e.bankName).filter(Boolean))).join(', ') || undefined)
            : undefined;

        const finalAmountPaid = existingAmountPaid + newPaymentAmount;
        let finalStatus = invoiceToEdit ? invoiceToEdit.status : PurchaseOrderStatus.Received;
        if (totals.totalAmount > 0 && finalAmountPaid >= totals.totalAmount - 0.01) {
            finalStatus = PurchaseOrderStatus.Paid;
        } else if (finalStatus === PurchaseOrderStatus.Paid && finalAmountPaid < totals.totalAmount - 0.01) {
            finalStatus = PurchaseOrderStatus.Received;
        }

        const resolvedPaymentDate = finalAmountPaid > 0
            ? (invoiceToEdit?.paymentDate || new Date().toISOString().split('T')[0])
            : undefined;

        // Store full metadata in lineItems[0] JSONB for 100% Supabase persistence without schema migrations
        const updatedLineItems = [...lineItems];
        if (updatedLineItems.length > 0) {
            updatedLineItems[0] = {
                ...updatedLineItems[0],
                documentType: 'purchase_invoice',
                calculationMode,
                dueDate: dueDate || undefined,
                subject: showSubjectField ? (subject || undefined) : undefined,
                reference: reference.trim() || undefined,
                paymentMethod: resolvedPaymentMethod,
                checkNumber: resolvedCheckNumber,
                bankName: resolvedBankName,
                paymentDetails: cleanedPaymentDetails.length > 0 ? cleanedPaymentDetails : undefined,
                paymentDate: resolvedPaymentDate,
                sourceOrderId: invoiceToEdit?.sourceOrderId,
                notes: notes || undefined
            };
        }

        // Build newly added payment records for Expense logging
        const newEntriesWithAmount = isMultiEntryMode
            ? paymentEntries.filter(entry => !entry.isExisting && parseDecimalInput(entry.amount) > 0)
            : [];
        const initialPaymentsPayload = newEntriesWithAmount.length > 0
            ? newEntriesWithAmount.map(entry => ({
                amount: parseDecimalInput(entry.amount),
                method: entry.method,
                date: entry.dueDate || new Date().toISOString().split('T')[0],
                reference: entry.number.trim() || undefined,
                bankName: entry.bankName.trim() || undefined
            }))
            : (newPaymentAmount > 0 ? [{
                amount: newPaymentAmount,
                method: (resolvedPaymentMethod || 'Virement'),
                date: new Date().toISOString().split('T')[0],
                reference: resolvedCheckNumber,
                bankName: resolvedBankName
            }] : undefined);

        const invoicePayload = {
            documentType: 'purchase_invoice' as const,
            documentId: documentId || undefined,
            supplierId,
            supplierName: supplierNameDisplay,
            date,
            dueDate: dueDate || undefined,
            reference: reference.trim() || undefined,
            subject: showSubjectField ? (subject || undefined) : undefined,
            paymentMethod: resolvedPaymentMethod,
            checkNumber: resolvedCheckNumber,
            bankName: resolvedBankName,
            paymentDetails: cleanedPaymentDetails.length > 0 ? cleanedPaymentDetails : undefined,
            paymentDate: resolvedPaymentDate,
            sourceOrderId: invoiceToEdit?.sourceOrderId,
            notes: notes || undefined,
            lineItems: updatedLineItems,
            status: finalStatus,
            subTotal: totals.subTotal,
            vatAmount: totals.vatAmount,
            totalAmount: totals.totalAmount,
            amountPaid: finalAmountPaid,
            discountType: isDiscountEnabled ? discountType : undefined,
            discountValue: isDiscountEnabled ? parseDecimalInput(discountValue) : undefined,
            initialPayments: initialPaymentsPayload
        };

        setIsSubmitting(true);
        try {
            if (invoiceToEdit?.id) {
                await onSave(invoicePayload, invoiceToEdit.id);
            } else {
                await onSave(invoicePayload);
            }
            handleClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className={`fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`} aria-modal="true">
            <div className="absolute inset-0 bg-neutral-900/80 backdrop-blur-md" onClick={handleClose}></div>
            <div className={`relative w-full h-full md:h-auto md:max-h-[95vh] md:max-w-6xl bg-white md:rounded-3xl shadow-2xl transition-all duration-300 ease-out flex flex-col ${isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0 translate-y-10 md:translate-y-0'}`}>

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 md:rounded-t-3xl">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                            <FileText size={20} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">
                                {invoiceToEdit ? t('editPurchaseInvoice') : t('newPurchaseInvoice')}
                            </h3>
                            <div className="flex items-center gap-2 mt-0.5">
                                {invoiceToEdit && <p className="text-xs text-slate-500 font-mono">#{invoiceToEdit.documentId || invoiceToEdit.id}</p>}
                                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${previewStatusBadge.color}`}>
                                    {previewStatusBadge.label}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button onClick={handleClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200 transition-all">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="px-3 md:px-6 py-5 overflow-y-auto custom-scrollbar flex-1 space-y-6 pb-24 md:pb-8">
                    {/* Top Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-700 ml-1">{t('purchaseInvoiceNumber')} *</label>
                            <input
                                type="text"
                                value={documentId}
                                onChange={(e) => { setDocumentId(e.target.value); setIsDocIdManuallyEdited(true); }}
                                required
                                placeholder="FA-A/2026/00001"
                                className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12 font-mono"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-700 ml-1">{t('supplier')} *</label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12"
                            >
                                <option value="">-- {t('select')} --</option>
                                {suppliers.map(supplier => (
                                    <option key={supplier.id} value={supplier.id}>{supplier.company || supplier.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-700 ml-1">{t('date')} *</label>
                            <input
                                type="date"
                                value={date}
                                onChange={(e) => {
                                    const newDate = e.target.value;
                                    const prevYear = extractDocumentYear({ date });
                                    setDate(newDate);
                                    if (!invoiceToEdit && !isDocIdManuallyEdited && generateDocumentId && newDate) {
                                        const newYear = extractDocumentYear({ date: newDate });
                                        if (newYear !== prevYear) {
                                            setDocumentId(generateDocumentId(newYear));
                                        }
                                    }
                                }}
                                className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700 ml-1">
                                <Calendar size={14} className="text-emerald-600" /> {t('dueDate')} *
                            </label>
                            <input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="block w-full rounded-xl border-emerald-200 bg-emerald-50/40 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12 font-medium"
                            />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                            <label className="block text-sm font-bold text-slate-700 ml-1">{t('supplierInvoiceRef')}</label>
                            <input
                                type="text"
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                placeholder={language === 'fr' ? 'Ex: N° facture du fournisseur (optionnel)' : 'Supplier invoice ref (optional)'}
                                className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12"
                            />
                        </div>

                        <div className="sm:col-span-2 flex items-end">
                            {showSubjectField ? (
                                <div className="w-full space-y-1">
                                    <label className="block text-sm font-bold text-slate-700 ml-1">{t('subject')}</label>
                                    <div className="relative">
                                        <input
                                            type="text"
                                            value={subject}
                                            onChange={(e) => setSubject(e.target.value)}
                                            placeholder={t('subject')}
                                            className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12 pr-10"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => { setSubject(''); setShowSubjectField(false); }}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-500"
                                        >
                                            <X size={16} />
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowSubjectField(true)}
                                    className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1.5 bg-emerald-50 px-3 py-2.5 rounded-xl border border-emerald-100 h-12"
                                >
                                    <Plus size={14} /> {t('addSubject')}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Payment Method & Settlement Section */}
                    <div className="bg-emerald-50/40 p-4 md:p-5 rounded-3xl border border-emerald-100 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                                    <CreditCard size={17} />
                                </div>
                                <h4 className="text-sm font-bold text-slate-800">
                                    {language === 'fr' ? 'Mode de paiement & Règlement' : 'Payment Method & Settlement'}
                                </h4>
                            </div>
                            {totals.totalAmount > 0 && remainingAmount > 0.01 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (isMultiEntryMode && paymentEntries.length > 0) {
                                            const firstNew = paymentEntries.find(e => !e.isExisting);
                                            if (firstNew) {
                                                updatePaymentEntry(firstNew.id, { amount: formatDecimalForInput(Math.max(0, totals.totalAmount - existingAmountPaid), language) });
                                            } else {
                                                setPaymentEntries(prev => [...prev, { ...createEmptyPaymentEntry(paymentMethod === 'Effet' ? 'Effet' : 'Chèque'), amount: formatDecimalForInput(remainingAmount, language) }]);
                                            }
                                        } else {
                                            setNewPaymentAmountInput(formatDecimalForInput(Math.max(0, totals.totalAmount - existingAmountPaid), language));
                                        }
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm"
                                >
                                    <CheckCircle2 size={14} />
                                    {language === 'fr' ? 'Marquer comme payée (Solder)' : 'Mark as Paid'}
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1">
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider ml-1">{t('paymentMethod')}</label>
                                <select
                                    value={paymentMethod}
                                    onChange={(e) => handlePaymentMethodChange(e.target.value)}
                                    className="block w-full rounded-xl border-slate-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12 font-medium"
                                >
                                    <option value="Virement">Virement</option>
                                    <option value="Chèque">Chèque</option>
                                    <option value="Effet">Effet</option>
                                    <option value="Espèces">Espèces</option>
                                    <option value="Carte Bancaire">Carte Bancaire</option>
                                    <option value="Paiement multiple">Paiement multiple (Chèques / Effets / Mixte)</option>
                                </select>
                            </div>

                            {!isMultiEntryMode && (
                                <div className="space-y-1">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider ml-1">
                                        {invoiceToEdit
                                            ? (language === 'fr' ? 'Ajouter un versement' : 'Add Payment')
                                            : (language === 'fr' ? 'Montant payé' : 'Amount Paid')}
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="text"
                                            value={newPaymentAmountInput}
                                            onChange={(e) => setNewPaymentAmountInput(e.target.value)}
                                            placeholder="0.00"
                                            className="block w-full rounded-xl border-slate-200 bg-white shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm h-12 font-mono pr-14"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">{currencyCode}</span>
                                    </div>
                                </div>
                            )}

                            <div className={`grid grid-cols-2 gap-3 ${isMultiEntryMode ? 'md:col-span-2' : ''}`}>
                                <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 flex flex-col justify-center">
                                    <span className="text-[10px] font-bold uppercase text-slate-400">{language === 'fr' ? 'Total Payé' : 'Total Paid'}</span>
                                    <span className="text-sm font-black text-emerald-700 font-mono">
                                        {totalPaidPreview.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                    </span>
                                </div>
                                <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 flex flex-col justify-center">
                                    <span className="text-[10px] font-bold uppercase text-slate-400">{language === 'fr' ? 'Reste à payer' : 'Remaining'}</span>
                                    <span className={`text-sm font-black font-mono ${remainingAmount > 0.01 ? 'text-red-600' : 'text-emerald-600'}`}>
                                        {remainingAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Multi-entry check / effet / mixed repeater */}
                        {isMultiEntryMode && (
                            <div className="space-y-3 pt-2 border-t border-emerald-100">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-emerald-800">
                                        {language === 'fr'
                                            ? 'Détails des chèques / effets / règlements'
                                            : 'Check / Bill / Payment Details'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={addPaymentEntry}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-bold transition-all"
                                    >
                                        <Plus size={14} /> {language === 'fr' ? 'Ajouter un règlement' : 'Add entry'}
                                    </button>
                                </div>

                                <div className="space-y-2.5">
                                    {paymentEntries.map((entry, idx) => (
                                        <div key={entry.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 bg-white rounded-2xl border border-emerald-100 items-end">
                                            <div className="sm:col-span-2 space-y-1">
                                                <label className="block text-[10px] font-bold text-slate-500 uppercase">Mode #{idx + 1}</label>
                                                <select
                                                    value={entry.method}
                                                    onChange={(e) => updatePaymentEntry(entry.id, { method: e.target.value as PaymentEntryForm['method'] })}
                                                    className="block w-full rounded-lg border-slate-200 bg-slate-50 text-xs h-10"
                                                >
                                                    <option value="Chèque">Chèque</option>
                                                    <option value="Effet">Effet</option>
                                                    <option value="Virement">Virement</option>
                                                    <option value="Espèces">Espèces</option>
                                                    <option value="Carte Bancaire">Carte Bancaire</option>
                                                </select>
                                            </div>
                                            <div className="sm:col-span-2 space-y-1">
                                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                                    {entry.method === 'Effet' ? 'N° Effet' : entry.method === 'Chèque' ? 'N° Chèque' : 'Référence'}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={entry.number}
                                                    onChange={(e) => updatePaymentEntry(entry.id, { number: e.target.value })}
                                                    placeholder="Ex: 4567890"
                                                    className="block w-full rounded-lg border-slate-200 bg-slate-50 text-xs h-10 font-mono"
                                                />
                                            </div>
                                            <div className="sm:col-span-3 space-y-1">
                                                <label className="block text-[10px] font-bold text-slate-500 uppercase">Banque</label>
                                                <input
                                                    type="text"
                                                    value={entry.bankName}
                                                    onChange={(e) => updatePaymentEntry(entry.id, { bankName: e.target.value })}
                                                    placeholder="Ex: Attijariwafa Bank"
                                                    className="block w-full rounded-lg border-slate-200 bg-slate-50 text-xs h-10"
                                                />
                                            </div>
                                            <div className="sm:col-span-2 space-y-1">
                                                <label className="block text-[10px] font-bold text-slate-500 uppercase">Montant ({currencyCode})</label>
                                                <input
                                                    type="text"
                                                    value={entry.amount}
                                                    disabled={entry.isExisting}
                                                    onChange={(e) => updatePaymentEntry(entry.id, { amount: e.target.value })}
                                                    placeholder="0.00"
                                                    className={`block w-full rounded-lg border-slate-200 text-xs h-10 font-mono ${entry.isExisting ? 'bg-slate-100 text-slate-500' : 'bg-slate-50'}`}
                                                />
                                            </div>
                                            <div className="sm:col-span-2 space-y-1">
                                                <label className="block text-[10px] font-bold text-slate-500 uppercase">Date / Échéance</label>
                                                <input
                                                    type="date"
                                                    value={entry.dueDate}
                                                    onChange={(e) => updatePaymentEntry(entry.id, { dueDate: e.target.value })}
                                                    className="block w-full rounded-lg border-slate-200 bg-slate-50 text-xs h-10"
                                                />
                                            </div>
                                            <div className="sm:col-span-1 flex justify-end">
                                                {!entry.isExisting && paymentEntries.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removePaymentEntry(entry.id)}
                                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                        title={t('delete')}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                )}
                                                {entry.isExisting && (
                                                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">Payé</span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Calculation Mode Selector */}
                    <div className="space-y-2">
                        <label className="block text-sm font-bold text-slate-700 ml-1">Mode de calcul</label>
                        <div className="flex flex-wrap gap-2 p-1 bg-slate-100 rounded-2xl border border-slate-200 w-fit">
                            {[
                                { id: 'piece', label: 'Par pièce', icon: Package },
                                { id: 'm2', label: 'Par m² (Larg x Haut)', icon: Square },
                                { id: 'ml', label: 'Par mètre linéaire', icon: Ruler },
                                { id: 'kg', label: 'Par kg', icon: Weight },
                                { id: 'days', label: 'Par Jour', icon: Calculator }
                            ].map((mode) => (
                                <button
                                    key={mode.id}
                                    type="button"
                                    onClick={() => setCalculationMode(mode.id as any)}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                                        calculationMode === mode.id
                                            ? 'bg-white text-emerald-600 shadow-sm ring-1 ring-slate-200'
                                            : 'text-slate-500 hover:text-slate-700 hover:bg-white/50'
                                    }`}
                                >
                                    <mode.icon size={14} />
                                    {mode.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Add Item Form */}
                    <div className="bg-white p-4 md:p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                                    <Layers size={18} />
                                </div>
                                <h4 className="text-sm font-bold text-slate-800 tracking-tight">{t('items')}</h4>
                            </div>
                            <div className="h-px bg-slate-100 flex-1 mx-6 hidden md:block"></div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-24 gap-4 items-end">
                            <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">
                                    <Hash size={10} /> {t('refLabel')}
                                </label>
                                <input
                                    type="text"
                                    value={tempProductCode}
                                    onChange={(e) => setTempProductCode(e.target.value)}
                                    placeholder={t('reference')}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 focus:bg-white text-xs h-12"
                                />
                            </div>
                            <div className="col-span-1 md:col-span-12 lg:col-span-4">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">
                                    <Package size={10} /> {t('productAutoLabel')}
                                </label>
                                <SearchableProductSelect
                                    products={products}
                                    selectedProductId={selectedProductId}
                                    onSelect={handleProductSelect}
                                    placeholder={language === 'fr' ? 'Rechercher par nom ou réf...' : 'Search by name or ref...'}
                                />
                                {selectedProductId && products.find(p => p.id === selectedProductId)?.hasVariants && (
                                    <div className="mt-2">
                                        <label className="block text-[9px] font-bold text-emerald-600 uppercase mb-1 ml-1 font-mono">Variante *</label>
                                        <div className="flex flex-wrap gap-1.5">
                                            {products.find(p => p.id === selectedProductId)?.variants?.map(variant => (
                                                <button
                                                    key={variant.id}
                                                    type="button"
                                                    onClick={() => handleVariantSelect(variant.id)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                                        selectedVariantId === variant.id
                                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                            : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50'
                                                    }`}
                                                >
                                                    {variant.attributeValue} ({variant.stockQuantity || 0})
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="col-span-1 md:col-span-24 lg:col-span-4">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">
                                    <Tag size={10} /> {t('designationLabel')} *
                                </label>
                                <textarea
                                    value={tempName}
                                    onChange={(e) => setTempName(e.target.value)}
                                    placeholder={t('description')}
                                    rows={1}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 focus:bg-white text-xs py-3 px-3 min-h-[48px] resize-y"
                                />
                            </div>
                            <div className="col-span-1 md:col-span-12 lg:col-span-3">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">
                                    <Coins size={10} /> {isModeTTC ? t('puTTCLabel') : t('puHTLabel')}
                                </label>
                                <input
                                    type="text"
                                    value={tempPrice}
                                    onChange={(e) => setTempPrice(e.target.value)}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 focus:bg-white text-xs h-12 font-mono"
                                />
                            </div>
                            <div className="col-span-1 md:col-span-12 lg:col-span-3">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">
                                    <Calculator size={10} /> {t('quantity')}
                                </label>
                                <input
                                    type="text"
                                    value={itemQuantity}
                                    onChange={(e) => setItemQuantity(e.target.value)}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 focus:bg-white text-xs h-12"
                                />
                            </div>
                            {showLengthColumn && (
                                <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">{calculationMode === 'm2' ? 'Larg.' : 'Long.'}</label>
                                    <input
                                        type="text"
                                        value={tempLength}
                                        onChange={(e) => setTempLength(e.target.value)}
                                        className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                    />
                                </div>
                            )}
                            {showHeightColumn && (
                                <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">Haut.</label>
                                    <input
                                        type="text"
                                        value={tempHeight}
                                        onChange={(e) => setTempHeight(e.target.value)}
                                        className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                    />
                                </div>
                            )}
                            {isKg && (
                                <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">Poids (kg)</label>
                                    <input
                                        type="text"
                                        value={tempWeight}
                                        onChange={(e) => setTempWeight(e.target.value)}
                                        className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                    />
                                </div>
                            )}
                            {isDays && (
                                <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">Jours</label>
                                    <input
                                        type="text"
                                        value={tempDays}
                                        onChange={(e) => setTempDays(e.target.value)}
                                        className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                    />
                                </div>
                            )}
                            <div className="col-span-1 md:col-span-12 lg:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">{t('unit')}</label>
                                <input
                                    type="text"
                                    value={tempUnit}
                                    onChange={(e) => setTempUnit(e.target.value)}
                                    placeholder={t('unit')}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                />
                            </div>
                            <div className="col-span-1 md:col-span-12 lg:col-span-3">
                                <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider ml-1">{t('vat')}</label>
                                <select
                                    value={tempVat}
                                    onChange={(e) => setTempVat(parseInt(e.target.value, 10))}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50/50 text-xs h-12"
                                >
                                    {vatOptions.map(v => <option key={v} value={v}>{v}%</option>)}
                                </select>
                            </div>
                            <div className="col-span-1 md:col-span-24 lg:col-span-3">
                                <button
                                    type="button"
                                    onClick={handleAddItem}
                                    className="w-full inline-flex items-center justify-center h-12 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-200 transition-all text-[13px] font-bold gap-2"
                                >
                                    <Plus size={16} /> {t('add')}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Items Table */}
                    {lineItems.length > 0 ? (
                        <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-slate-200">
                                    <thead className="bg-slate-50">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-bold uppercase text-slate-500">{t('designationLabel')}</th>
                                            <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-24">{t('quantity')}</th>
                                            {showLengthColumn && <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-20">{calculationMode === 'm2' ? 'Larg.' : 'Long.'}</th>}
                                            {showHeightColumn && <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-20">Haut.</th>}
                                            {showWeightColumn && <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-20">Kg</th>}
                                            {showDaysColumn && <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-20">Jours</th>}
                                            <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-32">{isModeTTC ? t('puTTCLabel') : t('puHTLabel')}</th>
                                            <th className="px-3 py-3 text-right text-xs font-bold uppercase text-slate-500 w-24">{t('vat')}</th>
                                            <th className="px-4 py-3 text-right text-xs font-bold uppercase text-slate-500 w-32">Total HT</th>
                                            <th className="px-3 py-3 w-12"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {lineItems.map(item => {
                                            const lineHT = item.unitPrice * item.quantity * getLineMultiplier(item);
                                            const displayUnitPrice = isModeTTC ? (item.unitPrice * (1 + item.vat / 100)) : item.unitPrice;
                                            return (
                                                <tr key={item.id} className="hover:bg-slate-50/70">
                                                    <td className="px-4 py-3">
                                                        <input
                                                            type="text"
                                                            value={item.name}
                                                            onChange={(e) => updateLineItem(item.id, { name: e.target.value })}
                                                            className="w-full rounded-lg border-slate-200 text-sm py-1.5 px-2.5"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            value={item.quantity}
                                                            onChange={(e) => updateLineItem(item.id, { quantity: parseFloat(e.target.value) || 0 })}
                                                            className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                        />
                                                    </td>
                                                    {showLengthColumn && (
                                                        <td className="px-3 py-3">
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                value={item.length || 1}
                                                                onChange={(e) => updateLineItem(item.id, { length: parseFloat(e.target.value) || 1 })}
                                                                className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                            />
                                                        </td>
                                                    )}
                                                    {showHeightColumn && (
                                                        <td className="px-3 py-3">
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                value={item.height || 1}
                                                                onChange={(e) => updateLineItem(item.id, { height: parseFloat(e.target.value) || 1 })}
                                                                className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                            />
                                                        </td>
                                                    )}
                                                    {showWeightColumn && (
                                                        <td className="px-3 py-3">
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                value={item.weight || 1}
                                                                onChange={(e) => updateLineItem(item.id, { weight: parseFloat(e.target.value) || 1 })}
                                                                className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                            />
                                                        </td>
                                                    )}
                                                    {showDaysColumn && (
                                                        <td className="px-3 py-3">
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                value={item.days || 1}
                                                                onChange={(e) => updateLineItem(item.id, { days: parseFloat(e.target.value) || 1 })}
                                                                className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                            />
                                                        </td>
                                                    )}
                                                    <td className="px-3 py-3">
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            value={Number(displayUnitPrice.toFixed(2))}
                                                            onChange={(e) => {
                                                                const val = parseFloat(e.target.value) || 0;
                                                                const htPrice = isModeTTC ? (val / (1 + item.vat / 100)) : val;
                                                                updateLineItem(item.id, { unitPrice: htPrice });
                                                            }}
                                                            className="w-full rounded-lg border-slate-200 text-sm text-right py-1.5 px-2 font-mono"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <select
                                                            value={item.vat}
                                                            onChange={(e) => updateLineItem(item.id, { vat: parseInt(e.target.value, 10) })}
                                                            className="w-full rounded-lg border-slate-200 text-xs py-1.5"
                                                        >
                                                            {vatOptions.map(v => <option key={v} value={v}>{v}%</option>)}
                                                        </select>
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-sm font-bold text-slate-900 font-mono">
                                                        {lineHT.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                    <td className="px-3 py-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveItem(item.id)}
                                                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
                            {language === 'fr' ? 'Ajoutez au moins un article à la facture d\'achat.' : 'Add at least one item to the purchase invoice.'}
                        </div>
                    )}

                    {/* Discount, Notes & Totals */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <div className="flex items-center gap-3">
                                <input
                                    id="purchase-invoice-discount"
                                    type="checkbox"
                                    checked={isDiscountEnabled}
                                    onChange={(e) => setIsDiscountEnabled(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <label htmlFor="purchase-invoice-discount" className="text-sm font-bold text-slate-700">
                                    {t('globalDiscount') || 'Remise globale'}
                                </label>
                            </div>
                            {isDiscountEnabled && (
                                <div className="flex gap-2">
                                    <select
                                        value={discountType}
                                        onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
                                        className="rounded-xl border-slate-200 bg-slate-50 text-sm h-11"
                                    >
                                        <option value="percentage">%</option>
                                        <option value="fixed">{currencyCode}</option>
                                    </select>
                                    <input
                                        type="text"
                                        value={discountValue}
                                        onChange={(e) => setDiscountValue(e.target.value)}
                                        placeholder="0"
                                        className="flex-1 rounded-xl border-slate-200 bg-slate-50 text-sm h-11 font-mono"
                                    />
                                </div>
                            )}

                            <div className="space-y-1">
                                <label className="block text-sm font-bold text-slate-700 ml-1">{t('notes')}</label>
                                <textarea
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    rows={3}
                                    placeholder={language === 'fr' ? 'Notes ou conditions de règlement...' : 'Notes or payment terms...'}
                                    className="block w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm p-3"
                                />
                            </div>
                        </div>

                        <div className="bg-slate-50 p-5 rounded-3xl border border-slate-200 space-y-3 h-fit">
                            <div className="flex justify-between text-sm text-slate-600">
                                <span>Total HT</span>
                                <span className="font-bold font-mono">{totals.subTotal.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                            </div>
                            {totals.discountAmount > 0 && (
                                <div className="flex justify-between text-sm text-red-600">
                                    <span>Remise</span>
                                    <span className="font-bold font-mono">- {totals.discountAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-sm text-slate-600">
                                <span>TVA</span>
                                <span className="font-bold font-mono">{totals.vatAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                            </div>
                            <div className="border-t border-slate-200 pt-3 flex justify-between text-lg font-black text-slate-900">
                                <span>Total TTC</span>
                                <span className="font-mono text-emerald-700">{totals.totalAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                            </div>
                            <div className="border-t border-slate-200 pt-2.5 flex justify-between text-xs font-bold">
                                <span className="text-slate-500">{language === 'fr' ? 'Payé' : 'Paid'}</span>
                                <span className="text-emerald-600 font-mono">{totalPaidPreview.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}</span>
                            </div>
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-slate-500">{language === 'fr' ? 'Reste à payer' : 'Remaining'}</span>
                                <span className={`font-mono ${remainingAmount > 0.01 ? 'text-red-600' : 'text-emerald-600'}`}>
                                    {remainingAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {currencyCode}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/70 md:rounded-b-3xl">
                    <button
                        type="button"
                        onClick={handleClose}
                        className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition-all"
                    >
                        {t('cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSubmitting || !supplierId || lineItems.length === 0}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-md shadow-emerald-200 transition-all disabled:opacity-50"
                    >
                        {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                        {t('save')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CreatePurchaseInvoiceModal;
