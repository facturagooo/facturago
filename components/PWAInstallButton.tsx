import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Monitor, Share, PlusSquare, MoreVertical, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header' | 'landing';
  showFallbackGuide?: boolean;
  onAfterAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  showFallbackGuide = variant === 'sidebar',
  onAfterAction,
}) => {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const { language, isRTL } = useLanguage();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide completely when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  // Only show when natively installable, on iOS, or when fallback guide is explicitly enabled
  if (!isInstallable && !isIOS && !showFallbackGuide) {
    return null;
  }

  const copy = {
    fr: {
      buttonLabel: isMobile ? "Ajouter à l'écran d'accueil" : "Installer l'application",
      compactLabel: 'Installer',
      modalTitle: 'Installer Facturago',
      modalSubtitle: "Accédez à Facturago directement depuis votre bureau ou écran d'accueil, comme une vraie application.",
      iosTitle: 'Sur iPhone / iPad (Safari)',
      iosStep1: 'Appuyez sur le bouton Partager en bas de votre navigateur Safari.',
      iosStep2: "Faites défiler et appuyez sur « Sur l'écran d'accueil ».",
      iosStep3: 'Appuyez sur « Ajouter » en haut à droite.',
      androidTitle: 'Sur Android (Chrome)',
      androidStep1: 'Appuyez sur le menu (⋮) en haut à droite de Chrome.',
      androidStep2: "Appuyez sur « Installer l'application » ou « Ajouter à l'écran d'accueil ».",
      desktopTitle: 'Sur PC / Mac (Chrome / Edge)',
      desktopStep1: "Cliquez sur l'icône d'installation à droite de la barre d'adresse du navigateur.",
      desktopStep2: 'Cliquez sur « Installer » pour ajouter Facturago sur votre bureau.',
      installNow: 'Installer maintenant',
      close: 'Fermer',
    },
    ar: {
      buttonLabel: isMobile ? 'إضافة إلى الشاشة الرئيسية' : 'تثبيت التطبيق',
      compactLabel: 'تثبيت',
      modalTitle: 'تثبيت تطبيق Facturago',
      modalSubtitle: 'افتح Facturago مباشرة من سطح المكتب أو الشاشة الرئيسية لهاتفك كتطبيق مستقل.',
      iosTitle: 'على iPhone / iPad (Safari)',
      iosStep1: 'اضغط على زر المشاركة (Share) أسفل متصفح Safari.',
      iosStep2: 'مرر للأسفل واضغط على « إضافة إلى الشاشة الرئيسية ».',
      iosStep3: 'اضغط على « إضافة » في الأعلى.',
      androidTitle: 'على Android (Chrome)',
      androidStep1: 'اضغط على قائمة النقاط الثلاث (⋮) أعلى متصفح Chrome.',
      androidStep2: 'اختر « تثبيت التطبيق » أو « إضافة إلى الشاشة الرئيسية ».',
      desktopTitle: 'على الحاسوب (Chrome / Edge)',
      desktopStep1: 'اضغط على أيقونة التثبيت الموجودة في شريط العنوان أعلى المتصفح.',
      desktopStep2: 'اضغط على « تثبيت » لإضافة Facturago إلى سطح المكتب.',
      installNow: 'تثبيت الآن',
      close: 'إغلاق',
    },
    en: {
      buttonLabel: isMobile ? 'Add to Home Screen' : 'Install App',
      compactLabel: 'Install',
      modalTitle: 'Install Facturago',
      modalSubtitle: 'Launch Facturago right from your desktop or mobile home screen like a native app.',
      iosTitle: 'On iPhone / iPad (Safari)',
      iosStep1: 'Tap the Share button in the Safari toolbar.',
      iosStep2: 'Scroll down and tap "Add to Home Screen".',
      iosStep3: 'Tap "Add" in the top right corner.',
      androidTitle: 'On Android (Chrome)',
      androidStep1: 'Tap the menu icon (⋮) at the top right of Chrome.',
      androidStep2: 'Tap "Install app" or "Add to Home screen".',
      desktopTitle: 'On Desktop (Chrome / Edge)',
      desktopStep1: 'Click the Install icon on the right side of the browser address bar.',
      desktopStep2: 'Click "Install" to place Facturago on your desktop.',
      installNow: 'Install Now',
      close: 'Close',
    },
    es: {
      buttonLabel: isMobile ? 'Añadir a pantalla de inicio' : 'Instalar aplicación',
      compactLabel: 'Instalar',
      modalTitle: 'Instalar Facturago',
      modalSubtitle: 'Accede a Facturago directamente desde tu escritorio o pantalla de inicio.',
      iosTitle: 'En iPhone / iPad (Safari)',
      iosStep1: 'Pulsa el botón Compartir en la barra de Safari.',
      iosStep2: 'Desplázate y pulsa «Añadir a pantalla de inicio».',
      iosStep3: 'Pulsa «Añadir» arriba a la derecha.',
      androidTitle: 'En Android (Chrome)',
      androidStep1: 'Pulsa el menú (⋮) arriba a la derecha en Chrome.',
      androidStep2: 'Pulsa «Instalar aplicación» o «Añadir a pantalla de inicio».',
      desktopTitle: 'En PC / Mac (Chrome / Edge)',
      desktopStep1: 'Haz clic en el icono de instalación a la derecha de la barra de direcciones.',
      desktopStep2: 'Haz clic en «Instalar» para añadir Facturago a tu escritorio.',
      installNow: 'Instalar ahora',
      close: 'Cerrar',
    },
  };

  const t = copy[language] || copy.fr;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onAfterAction?.();
      }
      return;
    }
    setShowGuideModal(true);
  };

  const buttonClasses = {
    sidebar:
      'group -mx-2 flex w-full items-center gap-x-3 rounded-lg bg-white/15 hover:bg-white/25 p-2.5 text-sm font-semibold text-white ring-1 ring-white/20 transition-all duration-200 shadow-sm',
    header:
      'inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors',
    landing:
      'inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors',
  }[variant];

  const Icon = isMobile ? Smartphone : Download;

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        <Icon className={variant === 'header' ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'} aria-hidden="true" />
        <span className="truncate">{variant === 'header' ? t.compactLabel : t.buttonLabel}</span>
      </button>

      {showGuideModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
            onClick={() => setShowGuideModal(false)}
          >
            <div
              dir={isRTL ? 'rtl' : 'ltr'}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/pwa-192x192.png"
                    alt="Facturago"
                    className="h-12 w-12 rounded-xl shadow-md ring-1 ring-emerald-100"
                  />
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{t.modalTitle}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t.modalSubtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                  aria-label={t.close}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {isIOS ? (
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                      <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{t.iosTitle}</span>
                    </div>
                    <ol className="space-y-2 text-xs text-slate-600">
                      <li className="flex items-start gap-2">
                        <Share className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>1. {t.iosStep1}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <PlusSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>2. {t.iosStep2}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Download className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>3. {t.iosStep3}</span>
                      </li>
                    </ol>
                  </div>
                ) : isMobile ? (
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                      <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{t.androidTitle}</span>
                    </div>
                    <ol className="space-y-2 text-xs text-slate-600">
                      <li className="flex items-start gap-2">
                        <MoreVertical className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>1. {t.androidStep1}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <PlusSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>2. {t.androidStep2}</span>
                      </li>
                    </ol>
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                        <Monitor className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{t.desktopTitle}</span>
                      </div>
                      <ol className="space-y-1.5 text-xs text-slate-600">
                        <li>1. {t.desktopStep1}</li>
                        <li>2. {t.desktopStep2}</li>
                      </ol>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                        <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{t.androidTitle} / iOS</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        • {t.androidStep2}
                        <br />• {t.iosStep2}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                {isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await install();
                      if (ok) {
                        setShowGuideModal(false);
                        onAfterAction?.();
                      }
                    }}
                    className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 px-4 text-sm font-semibold text-white transition-colors"
                  >
                    {t.installNow}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className={`${isInstallable ? 'px-4' : 'w-full'} rounded-xl bg-slate-100 hover:bg-slate-200 py-2.5 text-sm font-semibold text-slate-700 transition-colors`}
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default PWAInstallButton;
