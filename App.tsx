
import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Menu, X, Files } from 'lucide-react';
import { Client, Product, Supplier, Quote, QuoteStatus, Invoice, InvoiceStatus, CompanySettings, Payment, PaymentDetailItem, StockMovement, DeliveryNote, PurchaseOrder, PurchaseOrderStatus, CreditNote, CreditNoteStatus, Expense, SalaryPayment, Employee, Attendance, LineItem } from './types';
import { dbService, initDB, getCurrentUserAndCompany, resetDBCache } from './db';
import { supabase } from './supabaseClient';
import { Session } from '@supabase/supabase-js';
import { AnimatePresence, motion } from 'framer-motion';
import { LanguageProvider } from './contexts/LanguageContext';
import { generateUUID } from './src/utils/uuid';
import { extractDocumentYear } from './utils/yearHelper';

import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import InvoicesComponent from './components/Invoices';
import ClientsComponent from './components/Clients';
import SuppliersComponent from './components/Suppliers';
import ProductsComponent from './components/Products';
import Quotes from './components/Quotes';
import TemplateCustomizer from './components/TemplateCustomizer';
import StockManagement from './components/StockManagement';
import DeliveryNotesComponent from './components/DeliveryNotes';
import PurchaseOrders from './components/PurchaseOrders';
import PurchaseInvoices from './components/PurchaseInvoices';
import CreditNotesComponent from './components/CreditNotes';
import { isPurchaseInvoice } from './utils/purchaseStatusHelper';
import PaymentTracking from './components/PaymentTracking';
import Statistics from './components/Statistics';
import Expenses from './components/Expenses';
import PersonnelManagement from './components/PersonnelManagement';
import LandingPage from './components/LandingPage';
import Login from './components/Login';
import ResetPassword from './components/ResetPassword';
import UserProfile from './components/UserProfile';
import YearlyArchives from './components/YearlyArchives';
import PWAInstallButton from './components/PWAInstallButton';
import OfflineIndicator from './components/OfflineIndicator';

const LoadingScreen = () => (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white relative overflow-hidden">
        <div className="absolute top-0 left-0 w-64 h-64 bg-emerald-50 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 right-0 w-64 h-64 bg-blue-50 rounded-full blur-3xl translate-x-1/2 translate-y-1/2"></div>
        <div className="relative z-10 flex flex-col items-center animate-in fade-in zoom-in duration-500">
            <div className="relative mb-8">
                <div className="absolute inset-0 bg-emerald-200 rounded-2xl blur-xl opacity-40 animate-pulse"></div>
                <div className="relative h-24 w-24 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl flex items-center justify-center text-white shadow-2xl">
                    <Files size={48} />
                </div>
            </div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight mb-4"><span>Facturago</span></h1>
            <div className="flex items-center gap-2 mb-2">
                <div className="h-2 w-2 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                <div className="h-2 w-2 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="h-2 w-2 bg-emerald-500 rounded-full animate-bounce"></div>
            </div>
            <p className="text-sm text-slate-400 font-medium"><span>Chargement de votre espace...</span></p>
        </div>
    </div>
);

const MainContent: React.FC = () => {
    const navigate = useNavigate();
    const [isSidebarOpen, setSidebarOpen] = useState(false);
    const [clients, setClients] = useState<Client[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [quotes, setQuotes] = useState<Quote[]>([]);
    const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
    const [deliveryNotes, setDeliveryNotes] = useState<DeliveryNote[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [attendances, setAttendances] = useState<Attendance[]>([]);
    const [salaryPayments, setSalaryPayments] = useState<SalaryPayment[]>([]);
    const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadData = async (isRetry = false, silent = false) => {
            if (!silent) {
                setIsLoading(true);
            }
            setError(null);
            try {
                await initDB();
                
                // Sequential loading instead of Promise.all to avoid database overload and timeouts
                const clientsData = await dbService.clients.getAll().catch(e => { console.warn("Clients load issue:", e); return []; });
                const productsData = await dbService.products.getAll().catch(e => { console.warn("Produits load issue:", e); return []; });
                const suppliersData = await dbService.suppliers.getAll().catch(e => { console.warn("Fournisseurs load issue:", e); return []; });
                const settingsData = await dbService.settings.get().catch(e => { console.warn("Paramètres load issue:", e); return null; });

                setClients((clientsData || []).sort((a,b) => (b.clientCode || '').localeCompare(a.clientCode || '')));
                setProducts((productsData || []).sort((a,b) => (b.productCode || '').localeCompare(a.productCode || '')));
                setSuppliers((suppliersData || []).sort((a,b) => (b.supplierCode || '').localeCompare(a.supplierCode || '')));
                setCompanySettings(settingsData);

                // Group 2: Main documents - Still sequential
                const quotesData = await dbService.quotes.getAll().catch(e => { console.warn("Devis load issue:", e); return []; });
                const invoicesData = await dbService.invoices.getAll().catch(e => { console.warn("Factures load issue:", e); return []; });
                const deliveryData = await dbService.deliveryNotes.getAll().catch(e => { console.warn("Bons de livraison load issue:", e); return []; });
                const purchaseOrdersData = await dbService.purchaseOrders.getAll().catch(e => { console.warn("Commandes load issue:", e); return []; });

                setQuotes((quotesData || []).sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
                setInvoices((invoicesData || []).sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
                setDeliveryNotes((deliveryData || []).sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
                setPurchaseOrders((purchaseOrdersData || []).sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));

                // Group 3: Secondary data - Sequential for stability
                try {
                    const creditNotesData = await dbService.creditNotes.getAll().catch(e => { console.warn("CreditNotes load failed", e); return []; });
                    const paymentsData = await dbService.payments.getAll().catch(e => { console.warn("Payments load failed", e); return []; });
                    const movementsData = await dbService.stockMovements.getAll().catch(e => { console.warn("Mouvements Stock load failed", e); return []; });
                    const expensesData = await dbService.expenses.getAll().catch(e => { console.warn("Dépenses load failed", e); return []; });
                    const salaryPaymentsData = await dbService.salaryPayments.getAll().catch(e => { console.warn("SalaryPayments load failed", e); return []; });
                    const employeesData = await dbService.employees.getAll().catch(e => { console.warn("Employees load failed", e); return []; });
                    const attendancesData = await dbService.attendances.getAll().catch(e => { console.warn("Attendances load failed", e); return []; });

                    setCreditNotes(creditNotesData.sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
                    setPayments(paymentsData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
                    setStockMovements(movementsData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
                    setExpenses(expensesData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
                    setSalaryPayments(salaryPaymentsData.sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()));
                    setEmployees(employeesData);
                    setAttendances(attendancesData);
                } catch (secondaryErr) {
                    console.warn("Some secondary data failed to load, but continuing...", secondaryErr);
                }
            } catch (err: any) {
                console.error("Failed to load data:", err);
                
                // Handle JWT expiration specifically
                if (!isRetry && (err?.message?.includes('JWT') || err?.message?.includes('expired'))) {
                    console.warn("JWT expired in loadData, attempting refresh...");
                    try {
                        const { data, error: refreshError } = await supabase.auth.refreshSession();
                        if (!refreshError && data.session) {
                            return loadData(true, silent); // Retry once
                        }
                    } catch (refreshException) {
                        console.error("Refresh session exception:", refreshException);
                    }
                }
                
                setError(err.message || "Impossible de charger les données.");
            } finally {
                if (!silent) {
                    setIsLoading(false);
                }
            }
        };
        loadData();
        
        const handleRefresh = (e?: any) => {
            const silent = e?.detail?.silent !== false;
            loadData(false, silent);
        };
        window.addEventListener('refreshAppData', handleRefresh);
        return () => window.removeEventListener('refreshAppData', handleRefresh);
    }, []);

    const updateCompanySettings = async (settings: CompanySettings) => {
        try {
            const updatedSettings = await dbService.settings.update(settings);
            setCompanySettings(updatedSettings);
        } catch (err: any) { 
            console.error("Save failed:", err);
            alert("Save failed\n" + (err.message || "Unknown error"));
            throw err;
        }
    };

    const getNextCode = (prefix: 'C' | 'P' | 'F', items: { clientCode?: string; productCode?: string; supplierCode?: string }[]) => {
        if (items.length === 0) return `${prefix}${(1).toString().padStart(3, '0')}`;
        const codes = items.map(item => {
            let code;
            if (prefix === 'C') code = item.clientCode;
            else if (prefix === 'P') code = item.productCode;
            else if (prefix === 'F') code = item.supplierCode;
            return parseInt(code?.substring(prefix.length) || '0', 10);
        });
        const maxCode = Math.max(0, ...codes);
        return `${prefix}${(maxCode + 1).toString().padStart(3, '0')}`;
    };

    const generateDocumentId = (type: 'quote' | 'invoice' | 'purchaseOrder' | 'purchaseInvoice' | 'deliveryNote' | 'creditNote', currentItems: { id: string, documentId?: string, date?: string }[], forcedRank?: number, overrideYear?: number) => {
        const targetYear = overrideYear || new Date().getFullYear();

        // Scope existing documents strictly to targetYear so every new year (e.g. 2027)
        // automatically restarts numbering from 1.
        const yearItems = currentItems.filter(item => extractDocumentYear(item) === targetYear);
        const hasPreviousYearDocs = currentItems.some(item => extractDocumentYear(item) < targetYear);

        const configKeys: Record<string, keyof CompanySettings> = {
            invoice: 'invoiceNumbering',
            quote: 'quoteNumbering',
            deliveryNote: 'deliveryNoteNumbering',
            purchaseOrder: 'purchaseOrderNumbering',
            purchaseInvoice: 'purchaseInvoiceNumbering',
            creditNote: 'creditNoteNumbering'
        };
        const config = companySettings?.[configKeys[type]] as any;

        // When rolling over to a new year after prior years exist, always restart at 1 automatically
        // (even if startNumber was customized > 1 for the initial onboarding year).
        const effectiveStart = hasPreviousYearDocs ? 1 : (config?.startNumber || 1);

        if (config) {
            const customPrefix = config.prefix || '';
            const sep = config.separator || '/';
            let yearStr = '';
            if (config.yearFormat === 'YYYY') yearStr = String(targetYear);
            else if (config.yearFormat === 'YY') yearStr = String(targetYear).slice(-2);
            const pattern = yearStr ? `${customPrefix}${sep}${yearStr}${sep}` : `${customPrefix}${sep}`;
            
            let nextNumber: number;
            if (forcedRank !== undefined) {
                nextNumber = effectiveStart + forcedRank - 1;
            } else {
                const numbers = yearItems.map(item => {
                    const idToCheck = item.documentId || item.id;
                    if (idToCheck && idToCheck.startsWith(pattern)) {
                        const numberPart = idToCheck.replace(pattern, '');
                        return !isNaN(Number(numberPart)) ? parseInt(numberPart, 10) : 0;
                    }
                    return 0;
                });
                const maxExisting = numbers.length > 0 ? Math.max(...numbers) : 0;
                nextNumber = Math.max(effectiveStart, maxExisting + 1);
            }
            return `${pattern}${String(nextNumber).padStart(config.padding || 5, '0')}`;
        }
        let prefix = '';
        switch (type) {
            case 'invoice': prefix = 'FAC'; break;
            case 'quote': prefix = 'DEV'; break;
            case 'deliveryNote': prefix = 'BL'; break;
            case 'purchaseOrder': prefix = 'BC'; break;
            case 'purchaseInvoice': prefix = 'FA-A'; break;
            case 'creditNote': prefix = 'AV'; break;
            default: prefix = 'DOC';
        }
        const pattern = `${prefix}/${targetYear}/`;
        let nextNumber: number;
        if (forcedRank !== undefined) {
            nextNumber = forcedRank;
        } else {
            const numbers = yearItems.map(item => {
                const idToCheck = item.documentId || item.id;
                if (idToCheck && idToCheck.startsWith(pattern)) {
                    const numberPart = idToCheck.replace(pattern, '');
                    return !isNaN(Number(numberPart)) ? parseInt(numberPart, 10) : 0;
                }
                return 0;
            });
            const maxExisting = numbers.length > 0 ? Math.max(...numbers) : 0;
            nextNumber = maxExisting + 1;
        }
        return `${pattern}${nextNumber.toString().padStart(5, '0')}`;
    };

    const resequenceDocumentIds = async (type: 'invoice' | 'quote' | 'deliveryNote' | 'purchaseOrder' | 'purchaseInvoice' | 'creditNote', itemsAfterDeletion: any[]) => {
        // Group documents by calendar year so each year's numbering sequence
        // stays strictly independent and restarts at 1 every new year.
        const itemsByYear = new Map<number, any[]>();
        itemsAfterDeletion.forEach(item => {
            const docYear = extractDocumentYear(item);
            const list = itemsByYear.get(docYear) || [];
            list.push(item);
            itemsByYear.set(docYear, list);
        });

        const sortedYears = Array.from(itemsByYear.keys()).sort((a, b) => a - b);
        const updates: any[] = [];
        const paymentUpdates: Payment[] = [];

        for (const docYear of sortedYears) {
            const yearGroup = itemsByYear.get(docYear) || [];
            // Sort items within this year by date ASC then by current documentId to maintain relative order
            const sorted = [...yearGroup].sort((a, b) => {
                const dateA = new Date(a.date).getTime();
                const dateB = new Date(b.date).getTime();
                if (dateA !== dateB) return dateA - dateB;
                return (a.documentId || '').localeCompare(b.documentId || '');
            });

            for (let i = 0; i < sorted.length; i++) {
                const item = sorted[i];
                const newRank = i + 1;
                const newDocId = generateDocumentId(type, itemsAfterDeletion, newRank, docYear);

                if (item.documentId !== newDocId) {
                    const updatedItem = { ...item, documentId: newDocId };
                    updates.push(updatedItem);
                    
                    // Special case: update related payments if invoice
                    if (type === 'invoice') {
                        const relatedPayments = payments.filter(p => p.invoiceId === item.id);
                        relatedPayments.forEach(p => {
                            if (p.invoiceNumber !== newDocId) {
                                paymentUpdates.push({ ...p, invoiceNumber: newDocId });
                            }
                        });
                    }
                }
            }
        }

        if (updates.length > 0) {
            try {
                // Batch updates in database
                const storeName = (type === 'purchaseOrder' || type === 'purchaseInvoice') ? 'purchaseOrders' : type + 's';
                await (dbService[storeName] as any).bulkUpdate(updates);
                
                if (paymentUpdates.length > 0) {
                    await dbService.payments.bulkUpdate(paymentUpdates);
                    setPayments(prev => {
                        const newPayments = [...prev];
                        paymentUpdates.forEach(upd => {
                            const idx = newPayments.findIndex(p => p.id === upd.id);
                            if (idx !== -1) newPayments[idx] = upd;
                        });
                        return newPayments;
                    });
                }

                // Update UI state
                const setters: Record<string, any> = {
                    invoice: setInvoices,
                    quote: setQuotes,
                    deliveryNote: setDeliveryNotes,
                    purchaseOrder: setPurchaseOrders,
                    purchaseInvoice: setPurchaseOrders,
                    creditNote: setCreditNotes
                };
                
                setters[type](prev => {
                    const newState = [...prev];
                    updates.forEach(upd => {
                        const idx = newState.findIndex(it => it.id === upd.id);
                        if (idx !== -1) newState[idx] = upd;
                    });
                    // Re-sort by documentId DESC for standard display
                    return newState.sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id));
                });

            } catch (err) {
                console.error(`Failed to resequence ${type}:`, err);
            }
        }
    };

    const addClient = async (client: Omit<Client, 'id' | 'clientCode'>) => {
        const newClient = { id: generateUUID(), clientCode: getNextCode('C', clients), ...client };
        await dbService.clients.add(newClient);
        setClients(prev => [newClient, ...prev].sort((a,b) => (b.clientCode || '').localeCompare(a.clientCode || '')));
    };
    const updateClient = async (updatedClient: Client) => {
        await dbService.clients.update(updatedClient);
        setClients(prev => prev.map(c => c.id === updatedClient.id ? updatedClient : c));
    };
    const deleteClient = async (clientIds: string | string[]) => {
        try {
            await dbService.clients.delete(clientIds);
            setClients(prev => prev.filter(c => Array.isArray(clientIds) ? !clientIds.includes(c.id) : c.id !== clientIds));
        } catch (error) {
            console.error('Error deleting client(s):', error);
        }
    };

    const updateProductStock = async (productId: string, quantityChange: number, variantId?: string) => {
        try {
            const product = await dbService.products.getById(productId);
            if(product) {
                let updatedProduct = { ...product };
                if (variantId && product.hasVariants && product.variants) {
                    updatedProduct.variants = product.variants.map(v => 
                        v.id === variantId ? { ...v, stockQuantity: (v.stockQuantity || 0) + quantityChange } : v
                    );
                    // Recompute total stock from variants
                    updatedProduct.stockQuantity = updatedProduct.variants.reduce((sum, v) => sum + (v.stockQuantity || 0), 0);
                } else {
                    updatedProduct.stockQuantity = (product.stockQuantity || 0) + quantityChange;
                }
                await dbService.products.update(updatedProduct);
                setProducts(prev => prev.map(p => p.id === productId ? updatedProduct : p));
            }
        } catch (error) {
            console.error("Error updating product stock:", error);
        }
    };
    const addStockMovement = async (movement: Omit<StockMovement, 'id'>) => {
        const newMovement = { id: generateUUID(), ...movement };
        await dbService.stockMovements.add(newMovement);
        setStockMovements(prev => [newMovement, ...prev]);
        await updateProductStock(movement.productId, movement.quantity, movement.variantId);
    };
    const addProducts = async (productsToImport: Omit<Product, 'id'>[]) => {
        try {
            let lastCode = 0;
            const prefix = 'P';
            
            // Find the highest numeric part in existing product codes
            products.forEach(p => {
                if (p.productCode && p.productCode.startsWith(prefix)) {
                    const num = parseInt(p.productCode.split('-')[1]);
                    if (!isNaN(num) && num > lastCode) lastCode = num;
                }
            });

            const productsWithIds: Product[] = productsToImport.map((p) => {
                let code = p.productCode;
                if (!code) {
                    lastCode++;
                    code = `${prefix}-${String(lastCode).padStart(4, '0')}`;
                }
                
                return {
                    id: generateUUID(),
                    productCode: code,
                    createdAt: new Date().toISOString().split('T')[0],
                    ...p
                };
            });

            // Use larger chunks for products themselves
            const savedProducts = await dbService.bulkAdd<Product>('products', productsWithIds);
            
            // Create stock movements for products with stock
            const movements: StockMovement[] = savedProducts
                .filter(p => p.stockQuantity && p.stockQuantity > 0)
                .map(p => ({
                    id: generateUUID(),
                    productId: p.id,
                    productName: p.name,
                    date: new Date().toISOString().split('T')[0],
                    quantity: p.stockQuantity!,
                    type: 'Initial' as const,
                    reference: 'Import'
                }));

            if (movements.length > 0) {
                await dbService.bulkAdd('stock_movements', movements);
            }

            setProducts(prev => [...savedProducts, ...prev].sort((a,b) => (b.productCode || '').localeCompare(a.productCode || '')));
            
            // Update stock movements list without full reload if possible, 
            // but for safety in large imports, a background refresh is good
            dbService.stockMovements.getAll().then(data => {
                setStockMovements(data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
            });
            
            return savedProducts;
        } catch (error: any) {
            console.error("Error in bulk add products:", error);
            const currentLang = localStorage.getItem('app_language') || 'fr';
            alert(currentLang === 'fr' 
                ? "Erreur lors de l'importation massive. Vérifiez que les codes produits sont uniques." 
                : "Error during bulk import. Ensure product codes are unique.");
            throw error;
        }
    };

    const addProduct = async (product: Omit<Product, 'id'>) => {
        const { stockQuantity, ...productData } = product;
        const newId = generateUUID();
        const newProduct: Product = { 
            id: newId, 
            productCode: product.productCode || getNextCode('P', products), 
            createdAt: new Date().toISOString().split('T')[0],
            stockQuantity: stockQuantity || 0,
            ...productData 
        };

        // Enregistrer le produit avec son stock initial direct
        await dbService.products.add(newProduct);
        
        // Mettre à jour l'état immédiatement avec la quantité correcte
        setProducts(prev => [newProduct, ...prev].sort((a,b) => (b.productCode || '').localeCompare(a.productCode || '')));
        
        if(stockQuantity && stockQuantity > 0) {
            // Ajouter le mouvement de stock sans appeler updateProductStock pour éviter le doublement
            const movement: StockMovement = {
                id: generateUUID(),
                productId: newId,
                productName: newProduct.name,
                date: new Date().toISOString().split('T')[0],
                quantity: stockQuantity,
                type: 'Initial',
                reference: 'Creation'
            };
            await dbService.stockMovements.add(movement);
            setStockMovements(prev => [movement, ...prev]);
        }
    };
    const updateProduct = async (updatedProduct: Product) => {
        await dbService.products.update(updatedProduct);
        setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
    };
    const deleteProducts = async (productIds: string | string[]) => {
        const ids = Array.isArray(productIds) ? productIds : [productIds];
        if (ids.length === 0) return;

        const deletedIds: string[] = [];
        const failedIds: string[] = [];

        try {
            // First, delete related stock movements to avoid foreign key constraints
            // We do this in chunks too to be safe
            const movementChunkSize = 20;
            for (let i = 0; i < ids.length; i += movementChunkSize) {
                const chunk = ids.slice(i, i + movementChunkSize);
                try {
                    await dbService.stockMovements.deleteByProduct(chunk);
                } catch (err) {
                    console.warn(`Failed to clean up stock movements for chunk starting at ${i}`, err);
                }
            }

            // Try deleting products in smaller chunks to isolate failures
            const productChunkSize = 20; 
            for (let i = 0; i < ids.length; i += productChunkSize) {
                const chunk = ids.slice(i, i + productChunkSize);
                try {
                    await dbService.products.delete(chunk);
                    deletedIds.push(...chunk);
                } catch (bulkError: any) {
                    console.warn(`Bulk/Chunked delete failed for chunk starting at ${i}, falling back to individual deletes for this chunk`, bulkError);
                    
                    // Fallback: try one by one for this chunk
                    for (const id of chunk) {
                        try {
                            // Try cleaning movements one last time for this specific ID
                            await dbService.stockMovements.deleteByProduct(id);
                            await dbService.products.delete(id);
                            deletedIds.push(id);
                        } catch (individualError: any) {
                            console.error(`Individual delete failed for product ${id}:`, individualError);
                            failedIds.push(id);
                        }
                    }
                }
            }

            if (deletedIds.length > 0) {
                setProducts(prev => prev.filter(p => !deletedIds.includes(p.id)));
            }

            if (failedIds.length > 0) {
                const currentLang = localStorage.getItem('app_language') || 'fr';
                const msg = currentLang === 'fr' 
                    ? `${deletedIds.length} produits supprimés. ${failedIds.length} n'ont pas pu être supprimés (utilisés dans des documents).`
                    : `${deletedIds.length} products deleted. ${failedIds.length} could not be deleted (referenced in documents).`;
                alert(msg);
            }
        } catch (error: any) {
            console.error('Error in deletion process:', error);
            alert("Une erreur est survenue lors de la suppression.");
        }
    };

    const addSupplier = async (supplier: Omit<Supplier, 'id' | 'supplierCode'>) => {
        const newSupplier = { id: generateUUID(), supplierCode: getNextCode('F', suppliers), ...supplier };
        await dbService.suppliers.add(newSupplier);
        setSuppliers(prev => [newSupplier, ...prev].sort((a,b) => (b.supplierCode || '').localeCompare(a.supplierCode || '')));
    };
    const updateSupplier = async (updatedSupplier: Supplier) => {
        await dbService.suppliers.update(updatedSupplier);
        setSuppliers(prev => prev.map(s => s.id === updatedSupplier.id ? updatedSupplier : s));
    };
    const deleteSupplier = async (supplierIds: string | string[]) => {
        try {
            await dbService.suppliers.delete(supplierIds);
            setSuppliers(prev => prev.filter(s => Array.isArray(supplierIds) ? !supplierIds.includes(s.id) : s.id !== supplierIds));
        } catch (error) {
            console.error('Error deleting supplier(s):', error);
        }
    };

    const addQuote = async (quoteData: any) => {
        try {
            const documentId = quoteData.documentId || generateDocumentId('quote', quotes, undefined, extractDocumentYear({ date: quoteData.date }));
            const { totalAmount, ...cleanQuoteData } = quoteData;
            const newQuote: Quote = { 
                id: generateUUID(), 
                documentId: documentId, 
                amount: quoteData.amount || (quoteData.subTotal + quoteData.vatAmount), 
                ...cleanQuoteData 
            };
            await dbService.quotes.add(newQuote);
            setQuotes(prev => [newQuote, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
        } catch (e: any) {
            console.error("Error creating quote", e);
            alert("Erreur création devis: " + e.message);
            throw e;
        }
    };
    const updateQuote = async (updatedQuote: Quote) => {
        try {
            const savedQuote = await dbService.quotes.update(updatedQuote);
            setQuotes(prev => prev.map(q => q.id === updatedQuote.id ? savedQuote : q));
        } catch (e: any) {
            console.error("Error updating quote", e);
            alert("Erreur mise à jour devis: " + e.message);
        }
    };
    const updateQuoteStatus = async (quoteId: string, newStatus: QuoteStatus) => {
        const quoteToUpdate = quotes.find(q => q.id === quoteId);
        if (quoteToUpdate) {
            const updatedQuote = { ...quoteToUpdate, status: newStatus };
            await dbService.quotes.update(updatedQuote);
            setQuotes(prev => prev.map(q => q.id === quoteId ? updatedQuote : q));
        }
    };
    const deleteQuote = async (quoteId: string) => {
        try {
            await dbService.quotes.delete(quoteId);
            const remaining = quotes.filter(q => q.id !== quoteId);
            setQuotes(remaining);
            await resequenceDocumentIds('quote', remaining);
        } catch (e: any) {
            alert("Erreur suppression devis: " + e.message);
        }
    };

    const addInvoice = async (invoiceData: Omit<Invoice, 'id' | 'amount' | 'amountPaid'> & { initialPayment?: any; initialPayments?: any[] }) => {
        try {
            const { initialPayment, initialPayments, ...invoiceFields } = invoiceData;
            const paymentsToRecord = (initialPayments && initialPayments.length > 0)
                ? initialPayments.filter(p => Number(p.amount) > 0)
                : (initialPayment && Number(initialPayment.amount) > 0 ? [initialPayment] : []);
            const totalInitialPaid = paymentsToRecord.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

            const documentId = invoiceFields.documentId || generateDocumentId('invoice', invoices, undefined, extractDocumentYear({ date: invoiceFields.date }));
            const newInvoice: Invoice = { id: generateUUID(), documentId: documentId, amount: invoiceFields.subTotal + invoiceFields.vatAmount, amountPaid: totalInitialPaid, ...invoiceFields };
            
            // Update stock if not draft
            if (newInvoice.status !== InvoiceStatus.Draft) {
                const stockChanges: Map<string, { qty: number, productId: string, variantId?: string, name: string }> = new Map();
                for (const item of newInvoice.lineItems) {
                    if (item.productId) {
                        const key = `${item.productId}-${item.variantId || 'base'}`;
                        const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                        current.qty += item.quantity;
                        stockChanges.set(key, current);
                    }
                }
                const changes = Array.from(stockChanges.values());
                for (const change of changes) {
                    await addStockMovement({
                        productId: change.productId,
                        variantId: change.variantId,
                        productName: change.name,
                        date: newInvoice.date,
                        quantity: -change.qty,
                        type: 'Vente',
                        reference: `Facture ${newInvoice.documentId || newInvoice.id}`
                    });
                }
            }

            await dbService.invoices.add(newInvoice);
            setInvoices(prev => [newInvoice, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
            if (paymentsToRecord.length > 0) {
                const createdPayments: Payment[] = [];
                for (const p of paymentsToRecord) {
                    const newPayment: Payment = {
                        id: generateUUID(),
                        invoiceId: newInvoice.id,
                        invoiceNumber: newInvoice.documentId || newInvoice.id,
                        clientId: newInvoice.clientId,
                        clientName: newInvoice.clientName,
                        date: p.date || newInvoice.date,
                        amount: Number(p.amount),
                        method: p.method || 'Virement',
                        reference: p.reference || p.checkNumber || undefined,
                        bankName: p.bankName || undefined,
                        notes: p.notes || 'Règlement à la création'
                    };
                    await dbService.payments.add(newPayment);
                    createdPayments.push(newPayment);
                }
                setPayments(prev => [...createdPayments, ...prev]);
            }
            return newInvoice;
        } catch (e: any) {
            console.error("Error creating invoice", e);
            alert("Erreur création facture: " + e.message);
            throw e;
        }
    };
    const updateInvoice = async (invoiceData: Invoice & { initialPayment?: any; initialPayments?: any[] }, id: string) => {
        try {
            const existingInvoice = invoices.find(i => i.id === id);
            if (!existingInvoice) return;
            const { initialPayment, initialPayments, ...invoiceFields } = invoiceData;
            const updatedInvoice: Invoice = { ...existingInvoice, ...invoiceFields };
            updatedInvoice.id = id; 

            // Handle stock changes
            const hasRelatedBL = deliveryNotes.some(dn => 
                (dn.invoiceId && dn.invoiceId === existingInvoice.id) || 
                (dn.invoiceId && existingInvoice.documentId && dn.invoiceId === existingInvoice.documentId)
            );
            
            if (!hasRelatedBL) {
                const stockChanges: Map<string, { qty: number, productId: string, variantId?: string, name: string }> = new Map();
                
                // 1. Calculate restoration of old quantities if it was not a draft
                if (existingInvoice.status !== InvoiceStatus.Draft) {
                    existingInvoice.lineItems.forEach(item => {
                        if (item.productId) {
                            const key = `${item.productId}-${item.variantId || 'base'}`;
                            const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                            current.qty += item.quantity;
                            stockChanges.set(key, current);
                        }
                    });
                }

                // 2. Calculate deduction of new quantities if it is not a draft
                if (updatedInvoice.status !== InvoiceStatus.Draft) {
                    updatedInvoice.lineItems.forEach(item => {
                        if (item.productId) {
                            const key = `${item.productId}-${item.variantId || 'base'}`;
                            const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                            current.qty -= item.quantity;
                            stockChanges.set(key, current);
                        }
                    });
                }

                // 3. Apply net changes sequentially
                const changes = Array.from(stockChanges.values());
                for (const change of changes) {
                    if (Math.abs(change.qty) > 0.000001) {
                        await addStockMovement({
                            productId: change.productId,
                            variantId: change.variantId,
                            productName: change.name,
                            date: updatedInvoice.date,
                            quantity: change.qty, // positive if added back, negative if removed
                            type: change.qty > 0 ? 'Retour' : 'Vente',
                            reference: `Modif Facture ${updatedInvoice.documentId || updatedInvoice.id}`
                        });
                    }
                }
            }

            const savedInvoice = await dbService.invoices.update(updatedInvoice);
            setInvoices(prev => prev.map(inv => inv.id === id ? savedInvoice : inv));
            const paymentsToRecord = (initialPayments && initialPayments.length > 0)
                ? initialPayments.filter(p => Number(p.amount) > 0)
                : (initialPayment && Number(initialPayment.amount) > 0 ? [initialPayment] : []);
            if (paymentsToRecord.length > 0) {
                const createdPayments: Payment[] = [];
                for (const p of paymentsToRecord) {
                    const newPayment: Payment = {
                        id: generateUUID(),
                        invoiceId: id,
                        invoiceNumber: updatedInvoice.documentId || updatedInvoice.id,
                        clientId: updatedInvoice.clientId,
                        clientName: updatedInvoice.clientName,
                        date: p.date || new Date().toISOString().split('T')[0],
                        amount: Number(p.amount),
                        method: p.method || 'Virement',
                        reference: p.reference || p.checkNumber || undefined,
                        bankName: p.bankName || undefined,
                        notes: p.notes || 'Règlement ajouté lors de la modification'
                    };
                    await dbService.payments.add(newPayment);
                    createdPayments.push(newPayment);
                }
                setPayments(prev => [...createdPayments, ...prev]);
            }
        } catch (e: any) {
            console.error("Error updating invoice", e);
            alert("Erreur mise à jour facture: " + e.message);
            throw e;
        }
    };
    const deleteInvoice = async (invoiceId: string) => {
        try {
            const invoiceToDelete = invoices.find(inv => inv.id === invoiceId);
            if (invoiceToDelete && invoiceToDelete.status !== InvoiceStatus.Draft) {
                // Restore stock ONLY if no active Delivery Note (BL) exists for this invoice
                // (because if a BL exists, it's the one responsible for the stock deduction/holding)
                const hasRelatedBL = deliveryNotes.some(dn => 
                    (dn.invoiceId && dn.invoiceId === invoiceToDelete.id) || 
                    (dn.invoiceId && invoiceToDelete.documentId && dn.invoiceId === invoiceToDelete.documentId)
                );
                
                if (!hasRelatedBL) {
                    // Restore stock
                    for (const item of invoiceToDelete.lineItems) {
                        if (item.productId) {
                            await addStockMovement({
                                productId: item.productId,
                                variantId: item.variantId,
                                productName: item.name,
                                date: new Date().toISOString().split('T')[0],
                                quantity: item.quantity,
                                type: 'Retour',
                                reference: `Suppr Facture ${invoiceToDelete.documentId || invoiceToDelete.id}`
                            });
                        }
                    }
                }
            }

            const relatedPayments = payments.filter(p => p.invoiceId === invoiceId);
            for(const p of relatedPayments) {
                await dbService.payments.delete(p.id);
            }

            const relatedCreditNotes = creditNotes.filter(cn => cn.invoiceId === invoiceId);
            for(const cn of relatedCreditNotes) {
                await dbService.creditNotes.delete(cn.id);
            }

            await dbService.invoices.delete(invoiceId);
            setPayments(prev => prev.filter(p => p.invoiceId !== invoiceId));
            setCreditNotes(prev => prev.filter(cn => cn.invoiceId !== invoiceId));
            
            const remaining = invoices.filter(inv => inv.id !== invoiceId);
            setInvoices(remaining);
            await resequenceDocumentIds('invoice', remaining);
        } catch (e: any) {
            alert("Erreur suppression facture: " + e.message);
        }
    };

    const addPayment = async (paymentData: Omit<Payment, 'id'> | Omit<Payment, 'id'>[]) => {
        try {
            const rawList = Array.isArray(paymentData) ? paymentData : [paymentData];
            const paymentsList = rawList.filter(p => Number(p.amount) > 0);
            if (paymentsList.length === 0) return;

            const createdPayments: Payment[] = [];
            for (const p of paymentsList) {
                const newPayment: Payment = { id: generateUUID(), ...p, amount: Number(p.amount) };
                await dbService.payments.add(newPayment);
                createdPayments.push(newPayment);
            }
            setPayments(prev => [...createdPayments, ...prev]);

            const firstPayment = createdPayments[0];
            const totalAddedAmount = createdPayments.reduce((sum, p) => sum + p.amount, 0);
            const lastPaymentDate = createdPayments[createdPayments.length - 1].date;

            const buildMergedPaymentMeta = (doc: { paymentMethod?: string; checkNumber?: string; bankName?: string; paymentDetails?: any[]; lineItems?: any[] }) => {
                const existingDetails = doc.paymentDetails || doc.lineItems?.[0]?.paymentDetails || [];
                const baseDetails = existingDetails.length > 0
                    ? [...existingDetails]
                    : ((doc.paymentMethod === 'Chèque' || doc.paymentMethod === 'Effet') && (doc.checkNumber || doc.bankName)
                        ? [{ method: doc.paymentMethod, number: doc.checkNumber, bankName: doc.bankName }]
                        : []);

                const incomingDetails = createdPayments.map(p => ({
                    id: p.id,
                    method: p.method,
                    number: p.reference || undefined,
                    bankName: p.bankName || undefined,
                    amount: p.amount,
                    dueDate: p.date || undefined
                }));

                const mergedDetails = [...baseDetails, ...incomingDetails];
                const uniqueMethods = Array.from(new Set(mergedDetails.map(d => d.method).filter(Boolean)));
                const summaryMethod = uniqueMethods.length === 1 ? uniqueMethods[0] : (uniqueMethods.length > 1 ? uniqueMethods.join(' / ') : firstPayment.method);
                const summaryNumbers = mergedDetails.map(d => d.number).filter(Boolean).join(', ') || undefined;
                const summaryBanks = Array.from(new Set(mergedDetails.map(d => d.bankName).filter(Boolean))).join(', ') || undefined;

                const updatedLineItems = doc.lineItems && doc.lineItems.length > 0
                    ? [
                        {
                            ...doc.lineItems[0],
                            paymentMethod: summaryMethod,
                            checkNumber: summaryNumbers,
                            bankName: summaryBanks,
                            paymentDetails: mergedDetails
                        },
                        ...doc.lineItems.slice(1)
                    ]
                    : doc.lineItems;

                return {
                    paymentMethod: summaryMethod,
                    checkNumber: summaryNumbers,
                    bankName: summaryBanks,
                    paymentDetails: mergedDetails,
                    lineItems: updatedLineItems
                };
            };

            // Check if payment is for an Invoice
            const invoice = invoices.find(inv => inv.id === firstPayment.invoiceId || inv.documentId === firstPayment.invoiceId);
            if (invoice) {
                const newAmountPaid = (invoice.amountPaid || 0) + totalAddedAmount;
                let newStatus = invoice.status;
                if (newAmountPaid >= invoice.amount - 0.1) {
                    newStatus = InvoiceStatus.Paid;
                } else if (newAmountPaid > 0) {
                    newStatus = InvoiceStatus.Partial;
                }
                const mergedMeta = buildMergedPaymentMeta(invoice);
                const updatedInvoice: Invoice = {
                    ...invoice,
                    amountPaid: newAmountPaid,
                    status: newStatus,
                    paymentDate: newStatus === InvoiceStatus.Paid ? lastPaymentDate : (invoice.paymentDate || lastPaymentDate),
                    paymentMethod: mergedMeta.paymentMethod,
                    checkNumber: mergedMeta.checkNumber,
                    bankName: mergedMeta.bankName,
                    paymentDetails: mergedMeta.paymentDetails,
                    lineItems: mergedMeta.lineItems || invoice.lineItems
                };
                await dbService.invoices.update(updatedInvoice);
                setInvoices(prev => prev.map(inv => inv.id === invoice.id ? updatedInvoice : inv));
            }

            // Check if payment is for a Delivery Note
            const note = deliveryNotes.find(dn => dn.id === firstPayment.invoiceId || dn.documentId === firstPayment.invoiceId);
            if (note) {
                const newPaymentAmount = (note.paymentAmount || 0) + totalAddedAmount;
                const total = note.totalAmount || 0;
                let newStatus = note.status;
                if (newPaymentAmount >= total - 0.1 && total > 0) {
                    newStatus = 'Payé';
                } else if (newPaymentAmount > 0) {
                    newStatus = 'Partiellement payé';
                }
                const mergedMeta = buildMergedPaymentMeta(note);
                const updatedNote: DeliveryNote = { 
                    ...note, 
                    paymentAmount: newPaymentAmount, 
                    status: newStatus, 
                    paymentDate: lastPaymentDate,
                    paymentMethod: mergedMeta.paymentMethod,
                    checkNumber: mergedMeta.checkNumber,
                    bankName: mergedMeta.bankName,
                    paymentDetails: mergedMeta.paymentDetails,
                    lineItems: mergedMeta.lineItems || note.lineItems
                };
                await dbService.deliveryNotes.update(updatedNote);
                setDeliveryNotes(prev => prev.map(dn => dn.id === note.id ? updatedNote : dn));
            }
        } catch (e: any) {
            console.error("Error adding payment", e);
            alert("Erreur ajout paiement: " + e.message);
            throw e;
        }
    };
    const updateInvoiceStatus = async (invoiceId: string, newStatus: InvoiceStatus) => {
        const invoiceToUpdate = invoices.find(inv => inv.id === invoiceId);
        if (invoiceToUpdate) {
            const oldStatus = invoiceToUpdate.status;
            const updatedInvoice = { ...invoiceToUpdate, status: newStatus };

            // Handle stock changes
            if (oldStatus === InvoiceStatus.Draft && newStatus !== InvoiceStatus.Draft) {
                // Check if a Delivery Note (BL) already exists for this invoice. 
                // If it does, the BL already handled the stock deduction.
                const hasRelatedBL = deliveryNotes.some(dn => 
                    (dn.invoiceId && dn.invoiceId === invoiceToUpdate.id) || 
                    (dn.invoiceId && invoiceToUpdate.documentId && dn.invoiceId === invoiceToUpdate.documentId)
                );
                
                if (!hasRelatedBL) {
                    // Deduct stock
                    for (const item of updatedInvoice.lineItems) {
                        if (item.productId) {
                            await addStockMovement({
                                productId: item.productId,
                                variantId: item.variantId,
                                productName: item.name,
                                date: new Date().toISOString().split('T')[0],
                                quantity: -item.quantity,
                                type: 'Vente',
                                reference: `Validation Facture ${updatedInvoice.documentId || updatedInvoice.id}`
                            });
                        }
                    }
                }
            } else if (oldStatus !== InvoiceStatus.Draft && newStatus === InvoiceStatus.Draft) {
                // Restore stock
                for (const item of updatedInvoice.lineItems) {
                    if (item.productId) {
                        await addStockMovement({
                            productId: item.productId,
                            variantId: item.variantId,
                            productName: item.name,
                            date: new Date().toISOString().split('T')[0],
                            quantity: item.quantity,
                            type: 'Retour',
                            reference: `Brouillon Facture ${updatedInvoice.documentId || updatedInvoice.id}`
                        });
                    }
                }
            }

            await dbService.invoices.update(updatedInvoice);
            setInvoices(prev => prev.map(inv => inv.id === invoiceId ? updatedInvoice : inv));
        }
    };
    const createInvoiceFromQuote = async (quoteId: string) => {
        const quote = quotes.find(q => q.id === quoteId);
        if (!quote) return;
        try {
            const invoiceDate = new Date().toISOString().split('T')[0];
            const documentId = generateDocumentId('invoice', invoices, undefined, extractDocumentYear({ date: invoiceDate }));
            const newInvoiceData: Invoice = { id: generateUUID(), documentId: documentId, quoteId: quote.id, clientId: quote.clientId, clientName: quote.clientName, date: invoiceDate, dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], status: InvoiceStatus.Pending, subject: quote.subject, reference: quote.reference, purchaseOrderNumber: quote.purchaseOrderNumber, lineItems: quote.lineItems, subTotal: quote.subTotal, vatAmount: quote.vatAmount, amount: quote.amount, amountPaid: 0 };
            
            // Deduct stock if not draft
            if (newInvoiceData.status !== InvoiceStatus.Draft) {
                const stockChanges: Map<string, { qty: number, productId: string, variantId?: string, name: string }> = new Map();
                for (const item of newInvoiceData.lineItems) {
                    if (item.productId) {
                        const key = `${item.productId}-${item.variantId || 'base'}`;
                        const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                        current.qty += item.quantity;
                        stockChanges.set(key, current);
                    }
                }
                const changes = Array.from(stockChanges.values());
                for (const change of changes) {
                    await addStockMovement({
                        productId: change.productId,
                        variantId: change.variantId,
                        productName: change.name,
                        date: newInvoiceData.date,
                        quantity: -change.qty,
                        type: 'Vente',
                        reference: `Facture ${newInvoiceData.documentId || newInvoiceData.id} (depuis Devis)`
                    });
                }
            }

            await dbService.invoices.add(newInvoiceData);
            setInvoices(prev => [newInvoiceData, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
            await updateQuoteStatus(quoteId, QuoteStatus.Converted);
        } catch (e: any) {
            alert("Erreur conversion: " + e.message);
        }
    };

    const addCreditNote = async (creditNoteData: Omit<CreditNote, 'id'>) => {
        try {
            const documentId = creditNoteData.documentId || generateDocumentId('creditNote', creditNotes, undefined, extractDocumentYear({ date: creditNoteData.date }));
            const newCreditNote: CreditNote = { id: generateUUID(), documentId: documentId, ...creditNoteData };
            await dbService.creditNotes.add(newCreditNote);
            setCreditNotes(prev => [newCreditNote, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
        } catch (e: any) {
            console.error("Error creating credit note", e);
            alert("Erreur création avoir: " + e.message);
            throw e;
        }
    };
    const updateCreditNote = async (updatedCreditNote: CreditNote) => {
        try {
            const savedCreditNote = await dbService.creditNotes.update(updatedCreditNote);
            setCreditNotes(prev => prev.map(cn => cn.id === updatedCreditNote.id ? savedCreditNote : cn));
        } catch (e: any) {
            console.error("Error updating credit note", e);
            alert("Erreur mise à jour avoir: " + e.message);
        }
    };
    const deleteCreditNote = async (id: string) => {
        try {
            await dbService.creditNotes.delete(id);
            const remaining = creditNotes.filter(cn => cn.id !== id);
            setCreditNotes(remaining);
            await resequenceDocumentIds('creditNote', remaining);
        } catch (e: any) {
            alert("Erreur suppression avoir: " + e.message);
        }
    };
    const updateCreditNoteStatus = async (id: string, newStatus: CreditNoteStatus) => {
        const cn = creditNotes.find(c => c.id === id);
        if (cn) {
            const updatedCn = { ...cn, status: newStatus };
            await dbService.creditNotes.update(updatedCn);
            setCreditNotes(prev => prev.map(c => c.id === id ? updatedCn : c));
        }
    };
    const createCreditNoteFromInvoice = async (invoiceId: string) => {
        const invoice = invoices.find(inv => inv.id === invoiceId);
        if (!invoice) return;
        try {
            const creditNoteDate = new Date().toISOString().split('T')[0];
            const documentId = generateDocumentId('creditNote', creditNotes, undefined, extractDocumentYear({ date: creditNoteDate }));
            const newCreditNote: CreditNote = { id: generateUUID(), documentId: documentId, invoiceId: invoice.documentId || invoice.id, clientId: invoice.clientId, clientName: invoice.clientName, date: creditNoteDate, status: CreditNoteStatus.Draft, subject: `Avoir sur facture ${invoice.documentId || invoice.id}`, reference: invoice.reference, lineItems: invoice.lineItems, subTotal: invoice.subTotal, vatAmount: invoice.vatAmount, amount: invoice.amount };
            await dbService.creditNotes.add(newCreditNote);
            setCreditNotes(prev => [newCreditNote, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
            navigate('/sales/credit-notes');
        } catch (e: any) {
            alert("Erreur création avoir: " + e.message);
        }
    };

    const createDeliveryNote = async (noteData: Omit<DeliveryNote, 'id'>) => {
        try {
            const documentId = noteData.documentId || generateDocumentId('deliveryNote', deliveryNotes, undefined, extractDocumentYear({ date: noteData.date }));
            const total = noteData.totalAmount || 0;
            const paid = noteData.paymentAmount || 0;
            let noteStatus = noteData.status || 'Livré';
            if (paid >= total - 0.1 && total > 0) {
                noteStatus = 'Payé';
            } else if (paid > 0) {
                noteStatus = 'Partiellement payé';
            }
            const newNote: DeliveryNote = { id: generateUUID(), documentId: documentId, ...noteData, status: noteStatus };
            await dbService.deliveryNotes.add(newNote);
            setDeliveryNotes(prev => [newNote, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));

            // If note has payment and is standalone, record in payments
            if (paid > 0 && !noteData.invoiceId) {
                const newPayment: Payment = {
                    id: generateUUID(),
                    invoiceId: newNote.id,
                    invoiceNumber: newNote.documentId || newNote.id,
                    clientId: newNote.clientId,
                    clientName: newNote.clientName,
                    date: newNote.paymentDate || newNote.date,
                    amount: paid,
                    method: (newNote.paymentMethod as any) || 'Espèces',
                    reference: newNote.checkNumber,
                    bankName: newNote.bankName
                };
                await dbService.payments.add(newPayment);
                setPayments(prev => [newPayment, ...prev]);
            }

            // Only deduct stock if this BL is NOT created from an existing invoice that already deducted stock
            const sourceInvoice = noteData.invoiceId ? invoices.find(inv => inv.documentId === noteData.invoiceId || inv.id === noteData.invoiceId) : null;
            const stockAlreadyDeducted = sourceInvoice && sourceInvoice.status !== InvoiceStatus.Draft;

            if (!stockAlreadyDeducted) {
                const stockChanges: Map<string, { qty: number, productId: string, variantId?: string, name: string }> = new Map();
                for (const item of noteData.lineItems) {
                    if (item.productId) {
                        const key = `${item.productId}-${item.variantId || 'base'}`;
                        const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                        current.qty += item.quantity;
                        stockChanges.set(key, current);
                    }
                }

                const changes = Array.from(stockChanges.values());
                for (const change of changes) {
                    await addStockMovement({ 
                        productId: change.productId, 
                        variantId: change.variantId,
                        productName: change.name, 
                        date: noteData.date, 
                        quantity: -change.qty, 
                        type: 'Vente', 
                        reference: `${documentId} ${noteData.invoiceId ? '(Facture ' + noteData.invoiceId + ')' : '(Manuel)'}` 
                    });
                }
            }
        } catch (e: any) {
            console.error("Error creating delivery note", e);
            alert("Erreur création BL: " + e.message);
            throw e;
        }
    };
    const updateDeliveryNote = async (updatedNote: DeliveryNote) => {
        try {
            const existingNote = deliveryNotes.find(n => n.id === updatedNote.id);
            const total = updatedNote.totalAmount || 0;
            const paid = updatedNote.paymentAmount || 0;
            let noteStatus = updatedNote.status || 'Livré';
            if (paid >= total - 0.1 && total > 0) {
                noteStatus = 'Payé';
            } else if (paid > 0) {
                noteStatus = 'Partiellement payé';
            }
            const noteWithStatus = { ...updatedNote, status: noteStatus };

            if (existingNote) {
                const stockChanges: Map<string, { qty: number, productId: string, variantId?: string, name: string }> = new Map();
                
                // 1. Calculate restoration of old quantities
                existingNote.lineItems.forEach(item => {
                    if (item.productId) {
                        const key = `${item.productId}-${item.variantId || 'base'}`;
                        const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                        current.qty += item.quantity;
                        stockChanges.set(key, current);
                    }
                });

                // 2. Calculate deduction of new quantities
                updatedNote.lineItems.forEach(item => {
                    if (item.productId) {
                        const key = `${item.productId}-${item.variantId || 'base'}`;
                        const current = stockChanges.get(key) || { qty: 0, productId: item.productId, variantId: item.variantId, name: item.name };
                        current.qty -= item.quantity;
                        stockChanges.set(key, current);
                    }
                });

                // 3. Apply net changes sequentially
                const changes = Array.from(stockChanges.values());
                for (const change of changes) {
                    if (Math.abs(change.qty) > 0.000001) {
                        await addStockMovement({
                            productId: change.productId,
                            variantId: change.variantId,
                            productName: change.name,
                            date: new Date().toISOString().split('T')[0],
                            quantity: change.qty, // Note: if qty > 0, it means we restored more than we deducted -> net addition to stock (Retour). If qty < 0, net deduction (Vente).
                            type: change.qty > 0 ? 'Retour' : 'Vente',
                            reference: `Modification BL ${updatedNote.documentId || updatedNote.id}`
                        });
                    }
                }
            }

            // Sync payment record for standalone BL
            if (!noteWithStatus.invoiceId) {
                const existingPayment = payments.find(p => p.invoiceId === updatedNote.id || p.invoiceId === updatedNote.documentId);
                if (paid > 0) {
                    if (existingPayment) {
                        const updatedPayment = {
                            ...existingPayment,
                            amount: paid,
                            date: noteWithStatus.paymentDate || noteWithStatus.date,
                            method: (noteWithStatus.paymentMethod as any) || existingPayment.method || 'Espèces',
                            reference: noteWithStatus.checkNumber,
                            bankName: noteWithStatus.bankName,
                            clientName: noteWithStatus.clientName
                        };
                        await dbService.payments.update(updatedPayment);
                        setPayments(prev => prev.map(p => p.id === existingPayment.id ? updatedPayment : p));
                    } else {
                        const newPayment: Payment = {
                            id: generateUUID(),
                            invoiceId: noteWithStatus.id,
                            invoiceNumber: noteWithStatus.documentId || noteWithStatus.id,
                            clientId: noteWithStatus.clientId,
                            clientName: noteWithStatus.clientName,
                            date: noteWithStatus.paymentDate || noteWithStatus.date,
                            amount: paid,
                            method: (noteWithStatus.paymentMethod as any) || 'Espèces',
                            reference: noteWithStatus.checkNumber,
                            bankName: noteWithStatus.bankName
                        };
                        await dbService.payments.add(newPayment);
                        setPayments(prev => [newPayment, ...prev]);
                    }
                } else if (existingPayment && paid === 0) {
                    await dbService.payments.delete(existingPayment.id);
                    setPayments(prev => prev.filter(p => p.id !== existingPayment.id));
                }
            }

            const savedNote = await dbService.deliveryNotes.update(noteWithStatus); 
            setDeliveryNotes(prev => prev.map(n => n.id === updatedNote.id ? savedNote : n));
        } catch (e: any) {
            console.error("Error updating delivery note", e);
            alert("Erreur mise à jour BL: " + e.message);
        }
    };
    const deleteDeliveryNote = async (noteId: string) => {
        try {
            const note = deliveryNotes.find(n => n.id === noteId);
            if (note) {
                const docId = note.documentId || note.id;
                // 1. Revert any stock movements explicitly associated with this BL
                const blMovements = stockMovements.filter(m => m.reference && m.reference.includes(docId));
                
                for (const m of blMovements) {
                    await updateProductStock(m.productId, -m.quantity, m.variantId);
                    await dbService.stockMovements.delete(m.id);
                }
                
                // 2. Clean up any payments linked to this BL
                const notePayments = payments.filter(p => p.invoiceId === noteId || p.invoiceId === docId);
                for (const p of notePayments) {
                    await dbService.payments.delete(p.id);
                }
                setPayments(prev => prev.filter(p => p.invoiceId !== noteId && p.invoiceId !== docId));

                // 3. If this BL was created from an invoice, and that invoice no longer exists,
                // we must revert the original Invoice's stock movements because the Invoice delegated it to this BL.
                if (note.invoiceId) {
                    const sourceInvoice = invoices.find(inv => inv.documentId === note.invoiceId || inv.id === note.invoiceId);
                    if (!sourceInvoice || sourceInvoice.status === InvoiceStatus.Draft) {
                        const invMovements = stockMovements.filter(m => m.reference && m.reference.includes(`Facture ${note.invoiceId}`));
                        for (const m of invMovements) {
                            if (!blMovements.some(bm => bm.id === m.id)) {
                                await updateProductStock(m.productId, -m.quantity, m.variantId);
                                await dbService.stockMovements.delete(m.id);
                            }
                        }
                        // Update local state for both types of movements
                        setStockMovements(prev => prev.filter(m => 
                            !blMovements.some(bm => bm.id === m.id) && 
                            !invMovements.some(im => im.id === m.id)
                        ));
                    } else {
                        setStockMovements(prev => prev.filter(m => !blMovements.some(bm => bm.id === m.id)));
                    }
                } else {
                    setStockMovements(prev => prev.filter(m => !blMovements.some(bm => bm.id === m.id)));
                }
            }
            await dbService.deliveryNotes.delete(noteId);
            const remaining = deliveryNotes.filter(n => n.id !== noteId);
            setDeliveryNotes(remaining);
            await resequenceDocumentIds('deliveryNote', remaining);
        } catch (e: any) {
            alert("Erreur suppression BL: " + e.message);
        }
    };
    const createInvoiceFromDeliveryNote = async (deliveryNoteIds: string | string[]) => {
        const targetIds = Array.isArray(deliveryNoteIds) ? deliveryNoteIds : [deliveryNoteIds];
        const notesToConvert = deliveryNotes
            .filter(n => targetIds.includes(n.id) && !n.invoiceId)
            .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.documentId || a.id).localeCompare(b.documentId || b.id));

        if (notesToConvert.length === 0) return;

        const firstNote = notesToConvert[0];
        if (notesToConvert.some(n => n.clientId !== firstNote.clientId)) {
            alert("Veuillez sélectionner uniquement des bons de livraison appartenant au même client.");
            return;
        }

        try {
            const invoiceDate = new Date().toISOString().split('T')[0];
            const documentId = generateDocumentId('invoice', invoices, undefined, extractDocumentYear({ date: invoiceDate }));

            let totalSubTotal = 0;
            let totalDiscountAmount = 0;
            let totalVatAmount = 0;
            let totalAmountPaid = 0;
            const mergedLineItems: LineItem[] = [];
            const mergedPaymentDetails: PaymentDetailItem[] = [];

            const getLineMult = (item: LineItem, calcMode: string) => {
                const mode = item.calculationMode || calcMode;
                if (mode === 'm2' || ((item.length || 0) > 1 && (item.height || 0) > 1)) return (item.length || 1) * (item.height || 1);
                if (mode === 'ml' || ((item.length || 0) > 1)) return (item.length || 1);
                if (mode === 'kg' || ((item.weight || 0) > 1)) return (item.weight || 1);
                if (mode === 'days' || ((item.days || 0) > 1)) return (item.days || 1);
                return 1;
            };

            notesToConvert.forEach((note, noteIdx) => {
                const calcMode = note.lineItems?.[0]?.calculationMode || 'piece';
                const noteSubTotal = (note.lineItems || []).reduce(
                    (acc, item) => acc + ((item.unitPrice || 0) * (item.quantity || 1) * getLineMult(item, calcMode)),
                    0
                );

                let noteDiscount = 0;
                const noteDoc = note as any;
                if (noteDoc.discountType && noteDoc.discountValue && noteDoc.discountValue > 0) {
                    noteDiscount = noteDoc.discountType === 'percentage'
                        ? noteSubTotal * (noteDoc.discountValue / 100)
                        : noteDoc.discountValue;
                }

                const noteVat = (note.lineItems || []).reduce((acc, item) => {
                    const itemTotalHT = (item.unitPrice || 0) * (item.quantity || 1) * getLineMult(item, calcMode);
                    const itemDiscount = noteSubTotal > 0 ? (itemTotalHT / noteSubTotal) * noteDiscount : 0;
                    const itemBaseForVat = itemTotalHT - itemDiscount;
                    const vatRate = typeof item.vat === 'number' ? item.vat : (companySettings?.defaultTva ?? 20);
                    return acc + (itemBaseForVat * (vatRate / 100));
                }, 0);

                totalSubTotal += noteSubTotal;
                totalDiscountAmount += noteDiscount;
                totalVatAmount += noteVat;
                totalAmountPaid += (note.paymentAmount || 0);

                (note.lineItems || []).forEach((item, itemIdx) => {
                    const vatRate = typeof item.vat === 'number' ? item.vat : (companySettings?.defaultTva ?? 20);
                    const resolvedCalcMode = item.calculationMode || (note.lineItems?.[0]?.calculationMode) || 'piece';
                    // Clean document-level metadata from cloned line items so it only lives on mergedLineItems[0]
                    const { subject: _s, paymentMethod: _pm, checkNumber: _cn, bankName: _bn, paymentDetails: _pd, notes: _n, purchaseOrderNumber: _po, dueDate: _dd, reference: _r, ...cleanItem } = item;
                    mergedLineItems.push({
                        ...cleanItem,
                        id: notesToConvert.length > 1 ? `${item.id || 'item'}-${noteIdx}-${itemIdx}-${generateUUID().slice(0, 6)}` : item.id,
                        calculationMode: resolvedCalcMode,
                        vat: vatRate
                    });
                });

                const existingNoteDetails = note.paymentDetails || note.lineItems?.[0]?.paymentDetails || [];
                if (existingNoteDetails.length > 0) {
                    mergedPaymentDetails.push(...existingNoteDetails);
                } else if (note.paymentMethod) {
                    mergedPaymentDetails.push({
                        method: note.paymentMethod,
                        number: note.checkNumber,
                        bankName: note.bankName,
                        amount: note.paymentAmount && note.paymentAmount > 0 ? note.paymentAmount : undefined,
                        dueDate: note.paymentDate || undefined
                    });
                }
            });

            const calculatedTotalTTC = (totalSubTotal - totalDiscountAmount) + totalVatAmount;

            let invoiceStatus = InvoiceStatus.Pending;
            if (totalAmountPaid >= calculatedTotalTTC - 0.1 && calculatedTotalTTC > 0) {
                invoiceStatus = InvoiceStatus.Paid;
            } else if (totalAmountPaid > 0) {
                invoiceStatus = InvoiceStatus.Partial;
            }

            const blRefs = notesToConvert.map(n => n.documentId || n.id.slice(0, 8));
            const uniqueSubjects = Array.from(new Set(notesToConvert.map(n => n.subject || n.lineItems?.[0]?.subject).filter(Boolean)));
            const combinedSubject = notesToConvert.length === 1
                ? (firstNote.subject || `Facture depuis BL ${blRefs[0]}`)
                : (uniqueSubjects.length > 0
                    ? `Facture groupée (BL : ${blRefs.join(', ')}) - ${uniqueSubjects.join(' / ')}`
                    : `Facture groupée (BL : ${blRefs.join(', ')})`);

            const combinedReference = Array.from(new Set(notesToConvert.map(n => n.reference || n.lineItems?.[0]?.reference).filter(Boolean))).join(', ') || undefined;
            const combinedPO = Array.from(new Set(notesToConvert.map(n => n.purchaseOrderNumber || n.lineItems?.[0]?.purchaseOrderNumber).filter(Boolean))).join(', ') || undefined;
            const combinedNotes = Array.from(new Set(notesToConvert.map(n => n.notes || n.lineItems?.[0]?.notes).filter(Boolean))).join('\n') || undefined;

            const uniqueMethods = Array.from(new Set(mergedPaymentDetails.map(d => d.method).filter(Boolean)));
            const combinedPaymentMethod = uniqueMethods.length > 1
                ? uniqueMethods.join(' / ')
                : (uniqueMethods[0] || firstNote.paymentMethod);
            const combinedCheckNumber = mergedPaymentDetails.map(d => d.number).filter(Boolean).join(', ') || (notesToConvert.length === 1 ? firstNote.checkNumber : undefined);
            const combinedBankName = Array.from(new Set(mergedPaymentDetails.map(d => d.bankName).filter(Boolean))).join(', ') || (notesToConvert.length === 1 ? firstNote.bankName : undefined);

            let resolvedDiscountType: 'percentage' | 'fixed' | undefined;
            let resolvedDiscountValue: number | undefined;
            if (notesToConvert.length === 1) {
                resolvedDiscountType = (firstNote as any).discountType;
                resolvedDiscountValue = (firstNote as any).discountValue;
            } else if (totalDiscountAmount > 0) {
                resolvedDiscountType = 'fixed';
                resolvedDiscountValue = totalDiscountAmount;
            }

            const invoiceDueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

            if (mergedLineItems.length > 0) {
                mergedLineItems[0] = {
                    ...mergedLineItems[0],
                    subject: combinedSubject,
                    reference: combinedReference,
                    purchaseOrderNumber: combinedPO,
                    dueDate: invoiceDueDate,
                    notes: combinedNotes,
                    paymentMethod: combinedPaymentMethod,
                    checkNumber: combinedCheckNumber,
                    bankName: combinedBankName,
                    paymentDetails: mergedPaymentDetails.length > 0 ? mergedPaymentDetails : undefined
                };
            }

            const latestPaymentDate = notesToConvert
                .map(n => n.paymentDate || n.date)
                .filter(Boolean)
                .sort()
                .pop();

            const newInvoiceData: Invoice = { 
                id: generateUUID(), 
                documentId: documentId, 
                clientId: firstNote.clientId, 
                clientName: firstNote.clientName, 
                date: invoiceDate, 
                dueDate: invoiceDueDate, 
                status: invoiceStatus, 
                subject: combinedSubject, 
                reference: combinedReference, 
                purchaseOrderNumber: combinedPO, 
                notes: combinedNotes,
                lineItems: mergedLineItems, 
                subTotal: totalSubTotal, 
                vatAmount: totalVatAmount, 
                amount: calculatedTotalTTC, 
                amountPaid: totalAmountPaid,
                discountType: resolvedDiscountType,
                discountValue: resolvedDiscountValue,
                paymentMethod: combinedPaymentMethod,
                checkNumber: combinedCheckNumber,
                bankName: combinedBankName,
                paymentDetails: mergedPaymentDetails.length > 0 ? mergedPaymentDetails : undefined,
                paymentDate: totalAmountPaid > 0 ? latestPaymentDate : undefined
            };
            
            await dbService.invoices.add(newInvoiceData);
            setInvoices(prev => [newInvoiceData, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
            
            // Transfer existing payment records from each converted BL to the new Invoice to prevent double-counting
            const convertedNoteKeys = new Set<string>();
            notesToConvert.forEach(n => {
                convertedNoteKeys.add(n.id);
                if (n.documentId) convertedNoteKeys.add(n.documentId);
            });

            const existingBlPayments = payments.filter(p => convertedNoteKeys.has(p.invoiceId));
            const updatedPaymentsMap = new Map<string, Payment>();
            for (const p of existingBlPayments) {
                const updatedP: Payment = {
                    ...p,
                    invoiceId: newInvoiceData.id,
                    invoiceNumber: newInvoiceData.documentId || newInvoiceData.id
                };
                await dbService.payments.update(updatedP);
                updatedPaymentsMap.set(updatedP.id, updatedP);
            }

            const createdFallbackPayments: Payment[] = [];
            for (const note of notesToConvert) {
                const notePaid = note.paymentAmount || 0;
                const hasPaymentRow = existingBlPayments.some(p => p.invoiceId === note.id || (note.documentId && p.invoiceId === note.documentId));
                if (notePaid > 0 && !hasPaymentRow) {
                    const newP: Payment = {
                        id: generateUUID(),
                        invoiceId: newInvoiceData.id,
                        invoiceNumber: newInvoiceData.documentId || newInvoiceData.id,
                        clientId: newInvoiceData.clientId,
                        clientName: newInvoiceData.clientName,
                        date: note.paymentDate || note.date,
                        amount: notePaid,
                        method: (note.paymentMethod as any) || 'Espèces',
                        reference: note.checkNumber,
                        bankName: note.bankName,
                        notes: `Règlement BL ${note.documentId || note.id}`
                    };
                    await dbService.payments.add(newP);
                    createdFallbackPayments.push(newP);
                }
            }

            if (updatedPaymentsMap.size > 0 || createdFallbackPayments.length > 0) {
                setPayments(prev => [
                    ...createdFallbackPayments,
                    ...prev.map(p => updatedPaymentsMap.get(p.id) || p)
                ]);
            }

            // Link every converted BL to the new Invoice so none are counted separately
            const linkedInvoiceRef = newInvoiceData.documentId || newInvoiceData.id;
            const updatedNotesMap = new Map<string, DeliveryNote>();
            for (const note of notesToConvert) {
                const updatedNote = { ...note, invoiceId: linkedInvoiceRef };
                await dbService.deliveryNotes.update(updatedNote);
                updatedNotesMap.set(note.id, updatedNote);
            }
            setDeliveryNotes(prev => prev.map(n => updatedNotesMap.get(n.id) || n));
            
            navigate('/sales/invoices');
        } catch (e: any) {
            alert("Erreur conversion: " + e.message);
        }
    };

    const addExpense = async (expenseData: Omit<Expense, 'id'>) => {
        try {
            const newExpense = { id: generateUUID(), ...expenseData };
            await dbService.expenses.add(newExpense);
            setExpenses(prev => [newExpense, ...prev].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        } catch (e: any) {
            console.error("Error adding expense", e);
            alert("Erreur ajout dépense: " + e.message);
            throw e;
        }
    };

    const updateExpense = async (updatedExpense: Expense) => {
        try {
            const savedExpense = await dbService.expenses.update(updatedExpense);
            setExpenses(prev => prev.map(e => e.id === updatedExpense.id ? savedExpense : e));
        } catch (e: any) {
            console.error("Error updating expense", e);
            alert("Erreur mise à jour dépense: " + e.message);
            throw e;
        }
    };

    const deleteExpense = async (id: string | string[]) => {
        try {
            await dbService.expenses.delete(id);
            setExpenses(prev => prev.filter(e => Array.isArray(id) ? !id.includes(e.id) : e.id !== id));
        } catch (e: any) {
            console.error("Error deleting expense", e);
            alert("Erreur suppression dépense: " + e.message);
        }
    };

    const regularPurchaseOrders = purchaseOrders.filter(o => !isPurchaseInvoice(o));
    const purchaseInvoicesList = purchaseOrders.filter(o => isPurchaseInvoice(o));

    const addPurchaseOrder = async (orderData: Omit<PurchaseOrder, 'id'>) => {
        try {
            const documentId = orderData.documentId || generateDocumentId('purchaseOrder', regularPurchaseOrders, undefined, extractDocumentYear({ date: orderData.date }));
            const newOrder: PurchaseOrder = { id: generateUUID(), documentId: documentId, ...orderData, documentType: 'purchase_order' };
            await dbService.purchaseOrders.add(newOrder);
            setPurchaseOrders(prev => [newOrder, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));
        } catch (e: any) {
            console.error("Error creating purchase order", e);
            alert("Erreur création BC: " + e.message);
            throw e;
        }
    };
    const updatePurchaseOrder = async (updatedOrder: PurchaseOrder) => {
        try {
            const savedOrder = await dbService.purchaseOrders.update(updatedOrder);
            setPurchaseOrders(prev => prev.map(o => o.id === updatedOrder.id ? savedOrder : o));
        } catch (e: any) {
            console.error("Error updating purchase order", e);
            alert("Erreur mise à jour commande: " + e.message);
        }
    };
    const updatePurchaseOrderStatus = async (orderId: string, newStatus: PurchaseOrderStatus) => {
        const order = purchaseOrders.find(o => o.id === orderId);
        if (order) {
            const oldStatus = order.status;
            let updatedOrder = { ...order, status: newStatus };

            await dbService.purchaseOrders.update(updatedOrder);
            setPurchaseOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
            
            if (newStatus === PurchaseOrderStatus.Received && oldStatus !== PurchaseOrderStatus.Received) {
                 for (const item of order.lineItems) {
                    if (item.productId) {
                        await addStockMovement({ 
                            productId: item.productId, 
                            variantId: item.variantId,
                            productName: item.name, 
                            date: new Date().toISOString().split('T')[0], 
                            quantity: item.quantity, 
                            type: 'Achat', 
                            reference: `Reception ${order.documentId || order.id}` 
                        });
                    }
                }
            }
        }
    };
    const deletePurchaseOrder = async (orderId: string) => {
        try {
            const orderToDelete = purchaseOrders.find(o => o.id === orderId);
            const wasInvoice = orderToDelete ? isPurchaseInvoice(orderToDelete) : false;
            const refPatterns = [
                `Reception ${orderToDelete?.documentId || orderId}`,
                `Facture Achat ${orderToDelete?.documentId || orderId}`
            ];

            // Cleanup related stock movements (Achat)
            const relatedMovements = stockMovements.filter(m => m.reference && refPatterns.includes(m.reference));
            for (const m of relatedMovements) {
                await updateProductStock(m.productId, -m.quantity, m.variantId);
                await dbService.stockMovements.delete(m.id);
            }

            await dbService.purchaseOrders.delete(orderId);
            setStockMovements(prev => prev.filter(m => !m.reference || !refPatterns.includes(m.reference)));
            const remaining = purchaseOrders.filter(o => o.id !== orderId);
            setPurchaseOrders(remaining);

            if (wasInvoice) {
                await resequenceDocumentIds('purchaseInvoice', remaining.filter(o => isPurchaseInvoice(o)));
            } else {
                await resequenceDocumentIds('purchaseOrder', remaining.filter(o => !isPurchaseInvoice(o)));
            }
        } catch (e: any) {
            alert("Erreur suppression document d'achat: " + e.message);
        }
    };

    const addPurchaseInvoice = async (invoiceData: any) => {
        try {
            const { initialPayments, ...fields } = invoiceData;
            const documentId = fields.documentId || generateDocumentId('purchaseInvoice', purchaseInvoicesList, undefined, extractDocumentYear({ date: fields.date }));
            const updatedLineItems = [...(fields.lineItems || [])];
            if (updatedLineItems.length > 0) {
                updatedLineItems[0] = {
                    ...updatedLineItems[0],
                    documentType: 'purchase_invoice',
                    dueDate: fields.dueDate || updatedLineItems[0].dueDate,
                    reference: fields.reference || updatedLineItems[0].reference,
                    subject: fields.subject || updatedLineItems[0].subject,
                    paymentMethod: fields.paymentMethod || updatedLineItems[0].paymentMethod,
                    checkNumber: fields.checkNumber || updatedLineItems[0].checkNumber,
                    bankName: fields.bankName || updatedLineItems[0].bankName,
                    paymentDetails: fields.paymentDetails || updatedLineItems[0].paymentDetails,
                    paymentDate: fields.paymentDate || updatedLineItems[0].paymentDate,
                    sourceOrderId: fields.sourceOrderId || updatedLineItems[0].sourceOrderId,
                    notes: fields.notes || updatedLineItems[0].notes
                };
            }

            const newInvoice: PurchaseOrder = {
                id: generateUUID(),
                ...fields,
                documentId,
                documentType: 'purchase_invoice',
                lineItems: updatedLineItems
            };

            const savedInvoice = await dbService.purchaseOrders.add(newInvoice);
            setPurchaseOrders(prev => [savedInvoice, ...prev].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));

            // Add stock for non-draft purchase invoice (unless converted from an already received BC)
            if (savedInvoice.status !== PurchaseOrderStatus.Draft && !savedInvoice.sourceOrderId) {
                for (const item of savedInvoice.lineItems) {
                    if (item.productId) {
                        await addStockMovement({
                            productId: item.productId,
                            variantId: item.variantId,
                            productName: item.name,
                            date: savedInvoice.date,
                            quantity: item.quantity,
                            type: 'Achat',
                            reference: `Facture Achat ${savedInvoice.documentId || savedInvoice.id}`
                        });
                    }
                }
            }

            // Log initial supplier payments in expenses for Statistics tracking
            if (Array.isArray(initialPayments) && initialPayments.length > 0) {
                for (const p of initialPayments) {
                    if (Number(p.amount) > 0) {
                        await addExpense({
                            date: p.date || savedInvoice.date,
                            description: `Paiement Facture d'Achat #${savedInvoice.documentId || savedInvoice.id} - ${savedInvoice.supplierName} (${p.method}${p.reference ? ` N°${p.reference}` : ''})`,
                            amount: Number(p.amount),
                            category: 'Achats',
                            reference: p.reference || savedInvoice.documentId,
                            purchaseOrderId: savedInvoice.id
                        });
                    }
                }
            }

            return savedInvoice;
        } catch (e: any) {
            console.error("Error creating purchase invoice", e);
            alert("Erreur création facture d'achat: " + e.message);
            throw e;
        }
    };

    const updatePurchaseInvoice = async (invoiceData: any, id: string) => {
        try {
            const existing = purchaseOrders.find(o => o.id === id);
            if (!existing) return;
            const { initialPayments, ...fields } = invoiceData;
            const updatedLineItems = [...(fields.lineItems || existing.lineItems || [])];
            if (updatedLineItems.length > 0) {
                updatedLineItems[0] = {
                    ...updatedLineItems[0],
                    documentType: 'purchase_invoice',
                    dueDate: fields.dueDate,
                    reference: fields.reference,
                    subject: fields.subject,
                    paymentMethod: fields.paymentMethod,
                    checkNumber: fields.checkNumber,
                    bankName: fields.bankName,
                    paymentDetails: fields.paymentDetails,
                    paymentDate: fields.paymentDate,
                    sourceOrderId: fields.sourceOrderId || existing.sourceOrderId,
                    notes: fields.notes
                };
            }

            const updatedInvoice: PurchaseOrder = {
                ...existing,
                ...fields,
                id,
                documentType: 'purchase_invoice',
                lineItems: updatedLineItems
            };

            const saved = await dbService.purchaseOrders.update(updatedInvoice);
            setPurchaseOrders(prev => prev.map(o => o.id === id ? saved : o));

            if (Array.isArray(initialPayments) && initialPayments.length > 0) {
                for (const p of initialPayments) {
                    if (Number(p.amount) > 0) {
                        await addExpense({
                            date: p.date || new Date().toISOString().split('T')[0],
                            description: `Paiement Facture d'Achat #${saved.documentId || saved.id} - ${saved.supplierName} (${p.method}${p.reference ? ` N°${p.reference}` : ''})`,
                            amount: Number(p.amount),
                            category: 'Achats',
                            reference: p.reference || saved.documentId,
                            purchaseOrderId: saved.id
                        });
                    }
                }
            }
        } catch (e: any) {
            console.error("Error updating purchase invoice", e);
            alert("Erreur mise à jour facture d'achat: " + e.message);
            throw e;
        }
    };

    const recordPurchasePayment = async (
        order: PurchaseOrder,
        paymentLines: Array<{ id?: string; amount: number; method: 'Virement' | 'Chèque' | 'Effet' | 'Espèces' | 'Carte Bancaire'; reference?: string; bankName?: string; date: string }>
    ) => {
        try {
            const validLines = paymentLines.filter(l => Number(l.amount) > 0);
            if (validLines.length === 0) return;

            const totalAdded = validLines.reduce((sum, l) => sum + Number(l.amount), 0);
            const newAmountPaid = (Number(order.amountPaid) || 0) + totalAdded;
            const lastDate = validLines[validLines.length - 1].date || new Date().toISOString().split('T')[0];

            const existingDetails: PaymentDetailItem[] = order.paymentDetails || order.lineItems?.[0]?.paymentDetails || [];
            const baseDetails: PaymentDetailItem[] = existingDetails.length > 0
                ? [...existingDetails]
                : ((order.paymentMethod === 'Chèque' || order.paymentMethod === 'Effet') && (order.checkNumber || order.bankName)
                    ? [{ method: order.paymentMethod, number: order.checkNumber, bankName: order.bankName }]
                    : []);

            const incomingDetails: PaymentDetailItem[] = validLines.map(l => ({
                id: l.id || generateUUID(),
                method: l.method,
                number: l.reference?.trim() || undefined,
                bankName: l.bankName?.trim() || undefined,
                amount: Number(l.amount),
                dueDate: l.date || undefined
            }));

            const mergedDetails = [...baseDetails, ...incomingDetails];
            const uniqueMethods = Array.from(new Set(mergedDetails.map(d => d.method).filter(Boolean)));
            const summaryMethod = uniqueMethods.length === 1
                ? uniqueMethods[0]
                : (uniqueMethods.length > 1 ? uniqueMethods.join(' / ') : validLines[0].method);
            const summaryNumbers = mergedDetails.map(d => d.number).filter(Boolean).join(', ') || undefined;
            const summaryBanks = Array.from(new Set(mergedDetails.map(d => d.bankName).filter(Boolean))).join(', ') || undefined;

            const newStatus = (order.totalAmount > 0 && newAmountPaid >= order.totalAmount - 0.01)
                ? PurchaseOrderStatus.Paid
                : order.status;

            const updatedLineItems = order.lineItems && order.lineItems.length > 0
                ? [
                    {
                        ...order.lineItems[0],
                        documentType: isPurchaseInvoice(order) ? 'purchase_invoice' as const : order.lineItems[0].documentType,
                        dueDate: order.dueDate || order.lineItems[0].dueDate,
                        paymentMethod: summaryMethod,
                        checkNumber: summaryNumbers,
                        bankName: summaryBanks,
                        paymentDetails: mergedDetails,
                        paymentDate: lastDate
                    },
                    ...order.lineItems.slice(1)
                ]
                : order.lineItems;

            const updatedOrder: PurchaseOrder = {
                ...order,
                amountPaid: newAmountPaid,
                status: newStatus,
                paymentDate: lastDate,
                paymentMethod: summaryMethod,
                checkNumber: summaryNumbers,
                bankName: summaryBanks,
                paymentDetails: mergedDetails,
                lineItems: updatedLineItems
            };

            const savedOrder = await dbService.purchaseOrders.update(updatedOrder);
            setPurchaseOrders(prev => prev.map(o => o.id === order.id ? savedOrder : o));

            const docLabel = isPurchaseInvoice(order) ? "Facture d'Achat" : 'BC';
            for (const l of validLines) {
                await addExpense({
                    date: l.date || new Date().toISOString().split('T')[0],
                    description: `Paiement ${docLabel} #${order.documentId || order.id} - ${order.supplierName} (${l.method}${l.reference ? ` N°${l.reference}` : ''})`,
                    amount: Number(l.amount),
                    category: 'Achats',
                    reference: l.reference || order.documentId,
                    purchaseOrderId: order.id
                });
            }
        } catch (e: any) {
            console.error("Error recording purchase payment", e);
            alert("Erreur enregistrement paiement fournisseur: " + e.message);
            throw e;
        }
    };

    const convertPurchaseOrderToPurchaseInvoice = async (order: PurchaseOrder) => {
        try {
            const invoiceDate = new Date().toISOString().split('T')[0];
            const dueDate = order.dueDate || order.lineItems?.[0]?.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
            const documentId = generateDocumentId('purchaseInvoice', purchaseInvoicesList, undefined, extractDocumentYear({ date: invoiceDate }));

            const clonedItems = JSON.parse(JSON.stringify(order.lineItems || [])) as LineItem[];
            if (clonedItems.length > 0) {
                clonedItems[0] = {
                    ...clonedItems[0],
                    documentType: 'purchase_invoice',
                    dueDate,
                    reference: order.documentId || order.reference,
                    subject: order.subject || `Facture d'achat depuis ${order.documentId || order.id}`,
                    paymentMethod: order.paymentMethod || clonedItems[0].paymentMethod || 'Virement',
                    checkNumber: order.checkNumber || clonedItems[0].checkNumber,
                    bankName: order.bankName || clonedItems[0].bankName,
                    paymentDetails: order.paymentDetails || clonedItems[0].paymentDetails,
                    sourceOrderId: order.id,
                    notes: order.notes || clonedItems[0].notes
                };
            }

            const total = Number(order.totalAmount) || 0;
            const paid = Number(order.amountPaid) || 0;
            const newInvoice: PurchaseOrder = {
                id: generateUUID(),
                documentId,
                documentType: 'purchase_invoice',
                supplierId: order.supplierId,
                supplierName: order.supplierName,
                date: invoiceDate,
                dueDate,
                reference: order.documentId || order.reference,
                subject: order.subject || `Facture d'achat depuis ${order.documentId || order.id}`,
                paymentMethod: order.paymentMethod || order.lineItems?.[0]?.paymentMethod || 'Virement',
                checkNumber: order.checkNumber || order.lineItems?.[0]?.checkNumber,
                bankName: order.bankName || order.lineItems?.[0]?.bankName,
                paymentDetails: order.paymentDetails || order.lineItems?.[0]?.paymentDetails,
                sourceOrderId: order.id,
                notes: order.notes || order.lineItems?.[0]?.notes,
                lineItems: clonedItems,
                status: (total > 0 && paid >= total - 0.01) ? PurchaseOrderStatus.Paid : PurchaseOrderStatus.Received,
                subTotal: order.subTotal,
                vatAmount: order.vatAmount,
                totalAmount: order.totalAmount,
                amountPaid: paid,
                discountType: order.discountType,
                discountValue: order.discountValue,
                showDimensions: order.showDimensions
            };

            const savedInvoice = await dbService.purchaseOrders.add(newInvoice);

            // If original BC was not yet marked Received, add stock now
            if (order.status !== PurchaseOrderStatus.Received && order.status !== PurchaseOrderStatus.Paid) {
                for (const item of savedInvoice.lineItems) {
                    if (item.productId) {
                        await addStockMovement({
                            productId: item.productId,
                            variantId: item.variantId,
                            productName: item.name,
                            date: invoiceDate,
                            quantity: item.quantity,
                            type: 'Achat',
                            reference: `Facture Achat ${savedInvoice.documentId || savedInvoice.id}`
                        });
                    }
                }
            }

            // Mark source BC as converted so supplier debt is not double-counted
            const updatedSourceItems = [...(order.lineItems || [])];
            if (updatedSourceItems.length > 0) {
                updatedSourceItems[0] = {
                    ...updatedSourceItems[0],
                    convertedInvoiceId: savedInvoice.documentId || savedInvoice.id
                };
            }
            const updatedSourceOrder: PurchaseOrder = {
                ...order,
                convertedInvoiceId: savedInvoice.documentId || savedInvoice.id,
                lineItems: updatedSourceItems
            };
            const savedSourceOrder = await dbService.purchaseOrders.update(updatedSourceOrder);

            setPurchaseOrders(prev => [
                savedInvoice,
                ...prev.map(o => o.id === order.id ? savedSourceOrder : o)
            ].sort((a, b) => (b.documentId || b.id).localeCompare(a.documentId || a.id)));

            navigate('/purchases/invoices');
        } catch (e: any) {
            console.error("Error converting PO to Purchase Invoice", e);
            alert("Erreur conversion en facture d'achat: " + e.message);
        }
    };

    if (isLoading) { return <LoadingScreen />; }
    if (error) {
        return (
            <div className="flex h-screen items-center justify-center bg-red-50 p-4">
                <div className="w-full max-w-lg text-center">
                    <h2 className="text-xl font-bold text-red-700"><span>Erreur de Chargement</span></h2>
                    <p className="mt-2 text-neutral-700 bg-red-100 p-4 rounded-lg border border-red-200"><span>{error}</span></p>
                    <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                        <button 
                            onClick={() => window.location.reload()} 
                            className="px-6 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg shadow-sm hover:bg-emerald-700 transition-colors"
                        >
                            <span>Réessayer</span>
                        </button>
                        <button 
                            onClick={async () => {
                                try {
                                    await supabase.auth.signOut();
                                } catch (e) {
                                    console.error("Sign out error", e);
                                }
                                localStorage.clear();
                                sessionStorage.clear();
                                // Clear all cookies if possible
                                document.cookie.split(";").forEach((c) => {
                                    document.cookie = c
                                        .replace(/^ +/, "")
                                        .replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
                                });
                            }} 
                            className="px-6 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 transition-colors"
                        >
                            <span>Déconnexion</span>
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-screen bg-slate-100 text-neutral-800 overflow-hidden">
            <div className="bg-emerald-900 text-emerald-50 py-2 px-4 text-center text-[10px] sm:text-xs font-bold z-50 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-6 shadow-lg border-b border-emerald-800">
                <div dir="rtl" className="flex items-center gap-1.5 leading-relaxed">
                    <span className="opacity-90">لأي مشكلة أو مساعدة، تواصلوا معنا عبر الواتساب:</span>
                    <span dir="ltr" className="select-all underline decoration-emerald-500/50 font-mono text-white">+212 708-256858</span>
                </div>
                <div className="hidden sm:block w-px h-3 bg-emerald-700/50"></div>
                <div className="flex items-center gap-1.5 leading-relaxed">
                    <span className="uppercase tracking-tight opacity-90">Besoin d'aide ? Message WhatsApp au :</span>
                    <span className="select-all underline decoration-emerald-500/50 font-mono text-white">+212 708-256858</span>
                </div>
            </div>
            <div className="flex flex-1 overflow-hidden">
                <div className="hidden md:flex md:w-64 md:flex-col md:shrink-0 transition-all duration-300 shadow-xl z-20"><Sidebar showYearlyArchives={Boolean(companySettings?.groupDocumentsByYear)} /></div>
                {isSidebarOpen && (
                    <div className="fixed inset-0 z-50 flex md:hidden">
                        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 ease-in-out" onClick={() => setSidebarOpen(false)}></div>
                        <div className="relative flex w-72 max-w-[80%] flex-1 flex-col bg-emerald-600 shadow-2xl animate-slide-in">
                            <div className="absolute top-0 right-0 -mr-12 pt-4">
                                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus:outline-none ring-1 ring-white/20" onClick={() => setSidebarOpen(false)}>
                                    <X className="h-6 w-6" />
                                </button>
                            </div>
                            <Sidebar onClose={() => setSidebarOpen(false)} showYearlyArchives={Boolean(companySettings?.groupDocumentsByYear)} />
                        </div>
                    </div>
                )}
                <div className="flex flex-1 flex-col min-h-0 overflow-hidden w-full relative">
                    <div className="flex-1 overflow-y-auto bg-slate-50 w-full">
                        <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md px-4 py-3 md:hidden border-b border-slate-200 shadow-sm flex items-center justify-between w-full">
                            <div className="flex items-center gap-2">
                                <div className="h-8 w-8 bg-emerald-600 rounded-lg flex items-center justify-center text-white shadow-sm">
                                    <Files size={18} />
                                </div>
                                <h1 className="text-lg font-bold text-emerald-700 tracking-tight">Facturago</h1>
                            </div>
                            <div className="flex items-center gap-2">
                                <PWAInstallButton variant="header" />
                                <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus:outline-none" onClick={() => setSidebarOpen(true)}>
                                    <Menu className="h-6 w-6" />
                                </button>
                            </div>
                        </div>
                        <main className="p-4 sm:p-6 lg:p-8 w-full">
                        <Routes>
                            <Route path="/" element={<Navigate to="/dashboard" replace />} />
                            <Route path="/dashboard" element={<Dashboard invoices={invoices} deliveryNotes={deliveryNotes} clients={clients} products={products} companySettings={companySettings} creditNotes={creditNotes} expenses={expenses} stockMovements={stockMovements} />} />
                            <Route path="/statistics" element={<Statistics invoices={invoices} deliveryNotes={deliveryNotes} payments={payments} purchaseOrders={purchaseOrders} products={products} creditNotes={creditNotes} expenses={expenses} salaryPayments={salaryPayments} stockMovements={stockMovements} companySettings={companySettings} />} />
                            <Route path="/archives" element={<YearlyArchives invoices={invoices} quotes={quotes} deliveryNotes={deliveryNotes} purchaseOrders={purchaseOrders} creditNotes={creditNotes} expenses={expenses} clients={clients} suppliers={suppliers} companySettings={companySettings} />} />
                            <Route path="/sales/quotes" element={<Quotes quotes={quotes} onUpdateQuoteStatus={updateQuoteStatus} onCreateInvoice={createInvoiceFromQuote} onAddQuote={addQuote} onUpdateQuote={updateQuote} onDeleteQuote={deleteQuote} clients={clients} products={products} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('quote', quotes, undefined, year)} />} />
                            <Route path="/sales/invoices" element={<InvoicesComponent invoices={invoices} onUpdateInvoiceStatus={updateInvoiceStatus} onAddPayment={addPayment} onCreateInvoice={addInvoice} onUpdateInvoice={updateInvoice} onDeleteInvoice={deleteInvoice} onCreateCreditNote={createCreditNoteFromInvoice} clients={clients} products={products} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('invoice', invoices, undefined, year)} />} />
                            <Route path="/sales/credit-notes" element={<CreditNotesComponent creditNotes={creditNotes} onUpdateCreditNoteStatus={updateCreditNoteStatus} onCreateCreditNote={addCreditNote} onUpdateCreditNote={updateCreditNote} onDeleteCreditNote={deleteCreditNote} clients={clients} products={products} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('creditNote', creditNotes, undefined, year)} />} />
                            <Route path="/sales/payments" element={<PaymentTracking invoices={invoices} deliveryNotes={deliveryNotes} payments={payments} onAddPayment={addPayment} clients={clients} companySettings={companySettings} />} />
                            <Route path="/sales/delivery" element={<DeliveryNotesComponent deliveryNotes={deliveryNotes} invoices={invoices} onAddPayment={addPayment} onCreateDeliveryNote={createDeliveryNote} onUpdateDeliveryNote={updateDeliveryNote} onDeleteDeliveryNote={deleteDeliveryNote} onCreateInvoice={createInvoiceFromDeliveryNote} clients={clients} products={products} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('deliveryNote', deliveryNotes, undefined, year)} />} />
                            <Route path="/purchases/orders" element={<PurchaseOrders orders={regularPurchaseOrders} suppliers={suppliers} products={products} onAddOrder={addPurchaseOrder} onUpdateOrder={updatePurchaseOrder} onUpdateStatus={updatePurchaseOrderStatus} onDeleteOrder={deletePurchaseOrder} onConvertToInvoice={(order) => navigate('/sales/invoices', { state: { prefilledOrder: order } })} onConvertToPurchaseInvoice={convertPurchaseOrderToPurchaseInvoice} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('purchaseOrder', regularPurchaseOrders, undefined, year)} />} />
                            <Route path="/purchases/invoices" element={<PurchaseInvoices purchaseInvoices={purchaseInvoicesList} suppliers={suppliers} products={products} onAddPurchaseInvoice={addPurchaseInvoice} onUpdatePurchaseInvoice={updatePurchaseInvoice} onDeletePurchaseInvoice={deletePurchaseOrder} onRecordPurchasePayment={recordPurchasePayment} companySettings={companySettings} generateDocumentId={(year?: number) => generateDocumentId('purchaseInvoice', purchaseInvoicesList, undefined, year)} />} />
                            <Route path="/stock" element={<StockManagement products={products} movements={stockMovements} onAddMovement={addStockMovement} />} />
                            <Route path="/expenses" element={<Expenses expenses={expenses} onAddExpense={addExpense} onUpdateExpense={updateExpense} onDeleteExpense={deleteExpense} companySettings={companySettings} />} />
                            <Route path="/personnel" element={<PersonnelManagement companySettings={companySettings} onAddExpense={addExpense} initialEmployees={employees} initialAttendances={attendances} initialPayments={salaryPayments} />} />
                            <Route path="/clients" element={<ClientsComponent clients={clients} onAddClient={addClient} onUpdateClient={updateClient} onDeleteClient={deleteClient} onDeleteClients={deleteClient} />} />
                            <Route path="/suppliers" element={<SuppliersComponent suppliers={suppliers} purchaseOrders={purchaseOrders} onUpdatePurchaseOrder={updatePurchaseOrder} onRecordPurchasePayment={recordPurchasePayment} onAddExpense={addExpense} onAddSupplier={addSupplier} onUpdateSupplier={updateSupplier} onDeleteSupplier={deleteSupplier} onDeleteSuppliers={deleteSupplier} companySettings={companySettings} />} />
                            <Route path="/products" element={<ProductsComponent products={products} onAddProduct={addProduct} onAddProducts={addProducts} onUpdateProduct={updateProduct} onDeleteProduct={deleteProducts} onDeleteProducts={deleteProducts} companySettings={companySettings} />} />
                            <Route path="/products/new" element={<ProductsComponent products={products} onAddProduct={addProduct} onAddProducts={addProducts} onUpdateProduct={updateProduct} onDeleteProduct={deleteProducts} onDeleteProducts={deleteProducts} companySettings={companySettings} />} />
                            <Route path="/products/edit/:productId" element={<ProductsComponent products={products} onAddProduct={addProduct} onAddProducts={addProducts} onUpdateProduct={updateProduct} onDeleteProduct={deleteProducts} onDeleteProducts={deleteProducts} companySettings={companySettings} />} />
                            <Route path="/settings" element={<TemplateCustomizer settings={companySettings} onSave={updateCompanySettings} />} />
                            <Route path="/profile" element={<UserProfile />} />
                        </Routes>
                    </main>
                </div>
            </div>
        </div>
    </div>
);
};

const App: React.FC = () => {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [isResettingPassword, setIsResettingPassword] = useState(false);

    useEffect(() => {
        // Detect password recovery in URL elements on first load
        if (
            window.location.hash.includes('type=recovery') || 
            window.location.href.includes('type=recovery') ||
            window.location.hash.includes('error_code=')
        ) {
            console.log("Detected password recovery trigger from URL parameters");
            setIsResettingPassword(true);
        }

        const initSession = async () => {
            try {
                const { data: { session }, error } = await supabase.auth.getSession().catch(err => ({ data: { session: null }, error: err }));
                if (error) {
                    const msg = error.message || '';
                    if (msg.includes('Refresh Token') || msg.includes('JWT') || msg.includes('Invalid') || msg.includes('Auth session')) {
                        console.warn('Invalid auth token in initSession, clearing session.');
                        await supabase.auth.signOut().catch(() => {});
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                            const key = localStorage.key(i);
                            if (key && (key.includes('supabase.auth') || key.includes('sb-'))) {
                                localStorage.removeItem(key);
                            }
                        }
                    } else {
                        console.error("Session error:", error.message);
                    }
                }
                setSession(session);
            } catch (err) {
                console.error("Auth initialization exception:", err);
            } finally {
                setLoading(false);
            }
        };

        initSession();

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            console.log("Auth state change:", _event, session?.user?.email);
            if (_event === 'SIGNED_OUT' || _event === 'USER_UPDATED' && !session) {
                resetDBCache();
                // Clear any local storage that might interfere
                localStorage.removeItem('supabase.auth.token');
            }
            if (_event === 'PASSWORD_RECOVERY') {
                console.log("Supabase PASSWORD_RECOVERY event received!");
                setIsResettingPassword(true);
            }
            setSession(session);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    if (loading) { return <LoadingScreen />; }

    if (isResettingPassword) {
        return (
            <LanguageProvider>
                <ResetPassword onClose={() => {
                    setIsResettingPassword(false);
                    try {
                        window.history.replaceState(null, '', window.location.pathname + window.location.search);
                        window.location.hash = '#/dashboard';
                    } catch (e) {
                        console.error("Failed to clean up hash after password update:", e);
                    }
                }} />
            </LanguageProvider>
        );
    }

    return (
        <LanguageProvider>
            <HashRouter>
                <AnimatePresence mode="wait" key={session?.user?.id || 'public'}>
                    <Routes>
                        <Route 
                            path="/" 
                            element={
                                !session ? (
                                    <motion.div
                                        key="landing-wrapper"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="min-h-screen w-full bg-white"
                                    >
                                        <LandingPage />
                                    </motion.div>
                                ) : (
                                    <Navigate to="/dashboard" replace />
                                )
                            } 
                        />
                        <Route 
                            path="/login" 
                            element={
                                !session ? (
                                    <motion.div
                                        key="login-wrapper"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="min-h-screen w-full bg-slate-100"
                                    >
                                        <Login />
                                    </motion.div>
                                ) : (
                                    <Navigate to="/dashboard" replace />
                                )
                            } 
                        />
                        <Route 
                            path="/*" 
                            element={
                                session ? (
                                    <motion.div
                                        key={`app-wrapper-${session.user.id}`}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                        className="h-full w-full"
                                    >
                                        <MainContent />
                                    </motion.div>
                                ) : (
                                    <Navigate to="/" replace />
                                )
                            } 
                        />
                    </Routes>
                </AnimatePresence>
            </HashRouter>
            <OfflineIndicator />
        </LanguageProvider>
    );
};

export default App;
