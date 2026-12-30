import { PurchaseOrder, PurchaseOrderStatus } from '../types';

export type PurchasePaymentState = 'paid' | 'partial' | 'overdue' | 'pending' | 'draft' | 'cancelled';

export interface PurchaseStatusInfo {
    state: PurchasePaymentState;
    label: string;
    shortLabel: string;
    color: string;
    isOverdue: boolean;
    overdueDays: number;
    total: number;
    paid: number;
    remaining: number;
    dueDate?: string;
}

export const isPurchaseInvoice = (order: PurchaseOrder): boolean => {
    return order.documentType === 'purchase_invoice' || order.lineItems?.[0]?.documentType === 'purchase_invoice';
};

export const getEffectiveDueDate = (order: PurchaseOrder): string | undefined => {
    return order.dueDate || order.lineItems?.[0]?.dueDate || undefined;
};

export const getPurchaseStatusInfo = (order: PurchaseOrder, language: string = 'fr'): PurchaseStatusInfo => {
    const total = Number(order.totalAmount) || 0;
    const paid = Number(order.amountPaid) || 0;
    const remaining = Math.max(0, Number((total - paid).toFixed(2)));
    const dueDate = getEffectiveDueDate(order);

    let isOverdue = false;
    let overdueDays = 0;
    if (dueDate && remaining > 0.01 && order.status !== PurchaseOrderStatus.Cancelled && order.status !== PurchaseOrderStatus.Draft) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const due = new Date(dueDate);
        due.setHours(0, 0, 0, 0);
        if (!isNaN(due.getTime()) && due < today) {
            isOverdue = true;
            overdueDays = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
        }
    }

    let state: PurchasePaymentState = 'pending';
    if (order.status === PurchaseOrderStatus.Cancelled) {
        state = 'cancelled';
    } else if (order.status === PurchaseOrderStatus.Draft && paid <= 0.01) {
        state = 'draft';
    } else if (total > 0 && remaining <= 0.01) {
        state = 'paid';
    } else if (isOverdue) {
        state = 'overdue';
    } else if (paid > 0.01) {
        state = 'partial';
    } else {
        state = 'pending';
    }

    const labels: Record<PurchasePaymentState, { fr: string; en: string; es: string; ar: string; shortFr: string; shortEn: string }> = {
        paid: { fr: 'Payée', en: 'Paid', es: 'Pagada', ar: 'مدفوعة', shortFr: 'Payée', shortEn: 'Paid' },
        partial: { fr: 'Partiellement payée', en: 'Partially Paid', es: 'Pago parcial', ar: 'مدفوعة جزئياً', shortFr: 'Partielle', shortEn: 'Partial' },
        overdue: { fr: 'En retard', en: 'Overdue', es: 'Vencida', ar: 'متأخرة', shortFr: 'En retard', shortEn: 'Overdue' },
        pending: { fr: 'En attente', en: 'Pending', es: 'Pendiente', ar: 'قيد الانتظار', shortFr: 'En attente', shortEn: 'Pending' },
        draft: { fr: 'Brouillon', en: 'Draft', es: 'Borrador', ar: 'مسودة', shortFr: 'Brouillon', shortEn: 'Draft' },
        cancelled: { fr: 'Annulée', en: 'Cancelled', es: 'Cancelada', ar: 'ملغاة', shortFr: 'Annulée', shortEn: 'Cancelled' },
    };

    const colors: Record<PurchasePaymentState, string> = {
        paid: 'bg-green-100 text-green-700',
        partial: 'bg-blue-100 text-blue-700',
        overdue: 'bg-red-100 text-red-700',
        pending: 'bg-yellow-100 text-yellow-700',
        draft: 'bg-neutral-100 text-neutral-600',
        cancelled: 'bg-slate-100 text-slate-500',
    };

    const langKey = (['fr', 'en', 'es', 'ar'].includes(language) ? language : 'fr') as 'fr' | 'en' | 'es' | 'ar';
    return {
        state,
        label: labels[state][langKey],
        shortLabel: langKey === 'fr' ? labels[state].shortFr : (langKey === 'en' ? labels[state].shortEn : labels[state][langKey]),
        color: colors[state],
        isOverdue,
        overdueDays,
        total,
        paid,
        remaining,
        dueDate,
    };
};
