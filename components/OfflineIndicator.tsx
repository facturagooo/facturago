import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLanguage } from '../contexts/LanguageContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useLanguage();

  if (isOnline) return null;

  const message =
    language === 'ar'
      ? 'وضع عدم الاتصال — يتم استخدام البيانات المحفوظة.'
      : language === 'en'
      ? 'Offline Mode — Cached data is being used.'
      : language === 'es'
      ? 'Modo sin conexión — Se están usando datos en caché.'
      : 'Mode hors ligne — Les données en cache sont utilisées.';

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-amber-400/50">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
};

export default OfflineIndicator;
