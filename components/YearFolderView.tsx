import React from 'react';
import { Folder, FolderOpen, ArrowLeft, ChevronRight, Calendar, Search, Archive, Sparkles } from 'lucide-react';
import { YearGroupSummary } from '../utils/yearHelper';
import { useLanguage } from '../contexts/LanguageContext';

interface YearFolderGridProps<T> {
    groups: YearGroupSummary<T>[];
    onSelectYear: (year: number) => void;
    itemLabelPlural: string;
    itemLabelSingular: string;
    currencyCode?: string;
    showTotalAmount?: boolean;
    searchTerm?: string;
    onSearchChange?: (term: string) => void;
    searchPlaceholder?: string;
}

export function YearFolderGrid<T>({
    groups,
    onSelectYear,
    itemLabelPlural,
    itemLabelSingular,
    currencyCode = 'MAD',
    showTotalAmount = true,
    searchTerm,
    onSearchChange,
    searchPlaceholder,
}: YearFolderGridProps<T>) {
    const { t, isRTL, language } = useLanguage();
    const locale = language === 'ar' ? 'ar-MA' : language === 'es' ? 'es-ES' : language === 'en' ? 'en-US' : 'fr-FR';

    return (
        <div className="space-y-5">
            {onSearchChange && (
                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-neutral-200">
                    <div className="relative">
                        <div className={`pointer-events-none absolute inset-y-0 flex items-center ${isRTL ? 'right-0 pr-3' : 'left-0 pl-3'}`}>
                            <Search className="h-5 w-5 text-neutral-400" aria-hidden="true" />
                        </div>
                        <input
                            type="search"
                            placeholder={searchPlaceholder || t('searchAllFolders')}
                            value={searchTerm || ''}
                            onChange={(e) => onSearchChange(e.target.value)}
                            className={`block w-full rounded-lg border-neutral-300 py-2.5 text-neutral-900 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 sm:text-sm ${isRTL ? 'pr-10' : 'pl-10'}`}
                        />
                    </div>
                </div>
            )}

            {groups.length === 0 ? (
                <div className="rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-neutral-200">
                    <Folder className="mx-auto h-12 w-12 text-slate-300 mb-3" />
                    <h3 className="text-base font-bold text-slate-800">{t('noFoldersFound')}</h3>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                    {groups.map((group) => (
                        <button
                            key={group.year}
                            type="button"
                            onClick={() => onSelectYear(group.year)}
                            className={`group relative overflow-hidden rounded-2xl bg-white p-5 sm:p-6 text-left rtl:text-right shadow-sm ring-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${
                                group.isCurrentYear
                                    ? 'ring-emerald-200 hover:ring-emerald-400'
                                    : 'ring-neutral-200 hover:ring-amber-300'
                            }`}
                        >
                            {/* Top Accent Strip */}
                            <div
                                className={`absolute top-0 left-0 right-0 h-1.5 ${
                                    group.isCurrentYear
                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                                        : 'bg-gradient-to-r from-amber-400 to-orange-400'
                                }`}
                            />

                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5">
                                    <div
                                        className={`flex h-13 w-13 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${
                                            group.isCurrentYear
                                                ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100'
                                                : 'bg-amber-50 text-amber-600 ring-1 ring-amber-100'
                                        }`}
                                    >
                                        <Folder className="h-7 w-7 fill-current/15" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                                {t('folder')}
                                            </span>
                                        </div>
                                        <h3 className="text-2xl font-extrabold tracking-tight text-slate-900 leading-tight">
                                            {group.year}
                                        </h3>
                                    </div>
                                </div>

                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                                        group.isCurrentYear
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                    }`}
                                >
                                    {group.isCurrentYear ? (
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

                            <div className="mt-5 pt-4 border-t border-slate-100 flex items-end justify-between gap-2">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">
                                        <span className="font-bold text-slate-800 text-sm">{group.count}</span>{' '}
                                        {group.count === 1 ? itemLabelSingular : itemLabelPlural}
                                    </p>
                                    {showTotalAmount && (
                                        <p className="mt-1 text-base font-extrabold text-slate-900">
                                            {group.totalAmount.toLocaleString(locale, {
                                                style: 'currency',
                                                currency: currencyCode,
                                            })}
                                        </p>
                                    )}
                                </div>

                                <span className={`inline-flex items-center gap-1 text-xs font-bold transition-colors ${
                                    group.isCurrentYear
                                        ? 'text-emerald-600 group-hover:text-emerald-700'
                                        : 'text-amber-600 group-hover:text-amber-700'
                                }`}>
                                    <span>{t('openFolder')}</span>
                                    <ChevronRight className={`h-4 w-4 transition-transform group-hover:translate-x-0.5 ${isRTL ? 'rotate-180 group-hover:-translate-x-0.5' : ''}`} />
                                </span>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

interface YearFolderHeaderBarProps {
    selectedYear: number;
    availableYears: number[];
    onBack: () => void;
    onChangeYear: (year: number) => void;
    documentCount: number;
    itemLabelPlural: string;
    itemLabelSingular: string;
    totalAmount?: number;
    currencyCode?: string;
}

export const YearFolderHeaderBar: React.FC<YearFolderHeaderBarProps> = ({
    selectedYear,
    availableYears,
    onBack,
    onChangeYear,
    documentCount,
    itemLabelPlural,
    itemLabelSingular,
    totalAmount,
    currencyCode = 'MAD',
}) => {
    const { t, isRTL, language } = useLanguage();
    const isCurrentYear = selectedYear === new Date().getFullYear();
    const locale = language === 'ar' ? 'ar-MA' : language === 'es' ? 'es-ES' : language === 'en' ? 'en-US' : 'fr-FR';

    return (
        <div className="mb-4 rounded-xl bg-white p-3.5 sm:p-4 shadow-sm ring-1 ring-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-200 transition-colors active:scale-95"
                >
                    <ArrowLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
                    <span>{t('backToFolders')}</span>
                </button>

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg ${isCurrentYear ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                        <FolderOpen className="h-5 w-5" />
                    </div>
                    <span className="text-base sm:text-lg font-extrabold text-slate-900">
                        {t('folder')} {selectedYear}
                    </span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${isCurrentYear ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {isCurrentYear ? t('currentYear') : t('archivedYear')}
                    </span>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                <div className="text-xs sm:text-sm text-slate-600 font-medium">
                    <span className="font-bold text-slate-900">{documentCount}</span>{' '}
                    {documentCount === 1 ? itemLabelSingular : itemLabelPlural}
                    {totalAmount !== undefined && (
                        <span className="ml-2 font-bold text-emerald-700">
                            • {totalAmount.toLocaleString(locale, { style: 'currency', currency: currencyCode })}
                        </span>
                    )}
                </div>

                {availableYears.length > 1 && (
                    <div className="flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        <select
                            value={selectedYear}
                            onChange={(e) => onChangeYear(Number(e.target.value))}
                            className="rounded-lg border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-8 text-xs sm:text-sm font-bold text-slate-800 focus:border-emerald-500 focus:ring-emerald-500"
                        >
                            {availableYears.map((yr) => (
                                <option key={yr} value={yr}>
                                    {t('folder')} {yr}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>
        </div>
    );
};
