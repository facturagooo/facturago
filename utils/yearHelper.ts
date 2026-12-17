export interface YearGroupSummary<T> {
    year: number;
    items: T[];
    count: number;
    totalAmount: number;
    isCurrentYear: boolean;
}

/**
 * Reliably extracts the 4-digit year from a document's date or documentId.
 */
export const extractDocumentYear = (doc: { date?: string; documentId?: string; id?: string }): number => {
    if (doc.date) {
        const str = String(doc.date).trim();
        // Match YYYY-MM-DD or YYYY/MM/DD
        const isoMatch = str.match(/^(\d{4})[-/]/);
        if (isoMatch) {
            const yr = parseInt(isoMatch[1], 10);
            if (yr >= 2000 && yr <= 2100) return yr;
        }
        // Match DD/MM/YYYY or DD-MM-YYYY
        const dmyMatch = str.match(/[-/](\d{4})$/);
        if (dmyMatch) {
            const yr = parseInt(dmyMatch[1], 10);
            if (yr >= 2000 && yr <= 2100) return yr;
        }
        const parsed = new Date(str);
        if (!isNaN(parsed.getTime())) {
            const yr = parsed.getFullYear();
            if (yr >= 2000 && yr <= 2100) return yr;
        }
    }

    // Fallback: look for a 4-digit year in documentId (e.g. FAC/2026/00001)
    const idStr = doc.documentId || doc.id || '';
    const idYearMatch = idStr.match(/(20\d{2})/);
    if (idYearMatch) {
        const yr = parseInt(idYearMatch[1], 10);
        if (yr >= 2000 && yr <= 2100) return yr;
    }

    return new Date().getFullYear();
};

/**
 * Groups an array of documents into descending annual folders.
 * Always includes the current calendar year folder so that when a new year starts
 * (e.g. 2027), it is cleanly separated from previous archived years (e.g. 2026).
 */
export const groupItemsByYear = <T extends { date?: string; documentId?: string; id?: string }>(
    items: T[],
    getAmount?: (item: T) => number,
    includeCurrentYearIfEmpty: boolean = true
): YearGroupSummary<T>[] => {
    const currentYear = new Date().getFullYear();
    const map = new Map<number, T[]>();

    items.forEach((item) => {
        const year = extractDocumentYear(item);
        const existing = map.get(year) || [];
        existing.push(item);
        map.set(year, existing);
    });

    if (includeCurrentYearIfEmpty && !map.has(currentYear)) {
        map.set(currentYear, []);
    }

    const years = Array.from(map.keys()).sort((a, b) => b - a);

    return years.map((year) => {
        const yearItems = map.get(year) || [];
        const totalAmount = getAmount
            ? yearItems.reduce((sum, item) => sum + (Number(getAmount(item)) || 0), 0)
            : 0;
        return {
            year,
            items: yearItems,
            count: yearItems.length,
            totalAmount,
            isCurrentYear: year === currentYear,
        };
    });
};
